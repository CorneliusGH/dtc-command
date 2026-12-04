// Transition reads: the legacy-versus-direct weekly series, the channel economics and the wave plan.
import { world } from '@/lib/config';
import { addDays, asOf, isoDate, qtdShareOfWeek, qtdWeekRange, qtdWindow, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';
import { directGrossProfit, legacyGrossProfit, perWatch } from '@/lib/economics';
import { gateStatus } from '@/lib/gate';
import { getQtdByRegion, getRegionSummaries } from '@/lib/data/regions';

export type ChannelPoint = { week: string; legacyRev: number; directRev: number; legacyGp: number; directGp: number };
export type ChannelMarker = { date: string; label: string };
export type ChannelScope = {
  id: string;
  label: string;
  wave: number | null;
  points: ChannelPoint[];
  markers: ChannelMarker[];
  /** The first week from which direct stays above legacy, per measure; null when it has not crossed. */
  crossover: { revenue: string | null; grossProfit: string | null };
};

function firstStayingAbove(points: ChannelPoint[], legacy: keyof ChannelPoint, direct: keyof ChannelPoint): string | null {
  let first: string | null = null;
  for (let i = points.length - 1; i >= 0 && points[i][direct] > points[i][legacy]; i--) first = points[i].week;
  return first;
}

/**
 * Weekly wholesale sell-in against direct revenue, as revenue and as gross profit
 * (margins from config/world.json): national first, then one scope per region.
 * Full weeks only: the week of "today" is left out.
 */
export async function getChannelScopes(): Promise<ChannelScope[]> {
  const current = weekStart(asOf());
  const rows = await db.weeklyRegionMetric.findMany({
    where: { weekStart: { lt: current } },
    orderBy: { weekStart: 'asc' },
    select: { regionId: true, weekStart: true, sellInUsd: true, dtcEcomUsd: true, dtcAssistedUsd: true, boutiqueUsd: true },
  });
  if (rows.length === 0) return [];
  const build = (id: string, label: string, wave: number | null, regionIds: string[]): ChannelScope => {
    const byWeek = new Map<string, { legacy: number; direct: number }>();
    for (const r of rows) {
      if (!regionIds.includes(r.regionId)) continue;
      const k = isoDate(r.weekStart);
      const e = byWeek.get(k) ?? { legacy: 0, direct: 0 };
      e.legacy += r.sellInUsd;
      e.direct += r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd;
      byWeek.set(k, e);
    }
    const points = [...byWeek.entries()].map(([week, e]) => ({
      week,
      legacyRev: e.legacy,
      directRev: e.direct,
      legacyGp: legacyGrossProfit(e.legacy),
      directGp: directGrossProfit(e.direct),
    }));
    const last = points.at(-1)!.week;
    const w = world.waves.find((x) => x.wave === wave);
    const markers = [
      { date: world.announcement, label: 'Announcement' },
      { date: world.dtcLaunch, label: 'Direct launch' },
      ...(w ? [{ date: w.noticeDate, label: 'Notice' }, { date: w.exitDate, label: 'Exit' }] : []),
    ].filter((m) => m.date <= last);
    return {
      id,
      label,
      wave,
      points,
      markers,
      crossover: {
        revenue: firstStayingAbove(points, 'legacyRev', 'directRev'),
        grossProfit: firstStayingAbove(points, 'legacyGp', 'directGp'),
      },
    };
  };
  return [
    build('ALL', 'National', null, world.regions.map((r) => r.id)),
    ...world.regions.map((r) => build(r.id, r.name, r.wave, [r.id])),
  ];
}

/**
 * Quarter to date on the one window in lib/dates.ts, against the same days a year earlier.
 * This year's figures are the sum of the regions' (getQtdByRegion), so the national view and
 * the region views cannot disagree. The year before is the weekly rows 52 weeks back, each
 * taken for the same share of its week.
 */
export async function getChannelEconomics() {
  const window = qtdWindow();
  const weeks = await db.weeklyRegionMetric.findMany({ where: { weekStart: qtdWeekRange() }, distinct: ['weekStart'], select: { weekStart: true } });
  if (weeks.length === 0) return null;
  const [regions, prior] = await Promise.all([
    getQtdByRegion(),
    db.weeklyRegionMetric.groupBy({
      by: ['weekStart'],
      where: { weekStart: { in: weeks.map((w) => addDays(w.weekStart, -364)) } },
      _sum: { sellInUsd: true, dtcEcomUsd: true, dtcAssistedUsd: true, boutiqueUsd: true },
    }),
  ]);
  const directOf = (s: { dtcEcomUsd: number | null; dtcAssistedUsd: number | null; boutiqueUsd: number | null }) =>
    (s.dtcEcomUsd ?? 0) + (s.dtcAssistedUsd ?? 0) + (s.boutiqueUsd ?? 0);
  // A week of last year is a full week: it counts for the share of this year's week that is in the window.
  const share = (priorWeek: Date) => qtdShareOfWeek(addDays(priorWeek, 364));

  const legacyRev = regions.reduce((t, r) => t + r.sellInUsd, 0);
  const directRev = regions.reduce((t, r) => t + r.directUsd, 0);
  const priorLegacyRev = Math.round(prior.reduce((t, r) => t + (r._sum.sellInUsd ?? 0) * share(r.weekStart), 0));
  const priorDirectRev = Math.round(prior.reduce((t, r) => t + directOf(r._sum) * share(r.weekStart), 0));
  const row = (rev: number, gp: number, priorRev: number, priorGp: number) => ({ rev, gp, priorRev, priorGp });
  const legacy = row(legacyRev, legacyGrossProfit(legacyRev), priorLegacyRev, legacyGrossProfit(priorLegacyRev));
  const direct = row(directRev, directGrossProfit(directRev), priorDirectRev, directGrossProfit(priorDirectRev));
  return {
    from: window.from,
    to: addDays(window.to, -1),
    priorFrom: addDays(window.from, -364),
    legacy,
    direct,
    total: row(legacy.rev + direct.rev, legacy.gp + direct.gp, legacy.priorRev + direct.priorRev, legacy.priorGp + direct.priorGp),
    directOrders: regions.reduce((t, r) => t + r.orders, 0),
    /** The dealer margin on direct sales that no longer leaves the business (ASM-04). */
    dealerMarginRecapturedUsd: Math.round((directRev * world.dealerMarginPct) / 100),
    perWatch: perWatch(),
  };
}
export type ChannelEconomics = NonNullable<Awaited<ReturnType<typeof getChannelEconomics>>>;

/** The four waves with their regions, measures against the gates, and the wave gate proposal of each region. */
export async function getWavePlan() {
  const [summaries, gates] = await Promise.all([
    getRegionSummaries(),
    db.agentProposal.findMany({ where: { agent: 'wave_gate' }, orderBy: { createdAt: 'desc' } }),
  ]);
  return world.waves.map((wave) => ({
    wave,
    regions: summaries
      .filter((r) => r.wave.wave === wave.wave)
      .map((r) => ({ ...r, gate: gateStatus(r), gateProposal: gates.find((g) => g.regionId === r.id) ?? null })),
  }));
}
export type WavePlan = Awaited<ReturnType<typeof getWavePlan>>;
export type WavePlanRegion = WavePlan[number]['regions'][number];

/** Weekly sell-in and stock for one door, oldest first, full weeks only. */
export function getDoorWeekly(doorId: string) {
  return db.weeklyDoorMetric.findMany({
    where: { doorId, weekStart: { lt: weekStart(asOf()) } },
    orderBy: { weekStart: 'asc' },
    select: { weekStart: true, sellInUsd: true, stockUnits: true },
  });
}
