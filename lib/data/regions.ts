// Region-level reads: the summary strip, the gate measures and the weekly series.
import { world } from '@/lib/config';
import { asOf, qtdRange, qtdSum, qtdWeekRange, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';

/** Doors that leave the network with their wave (group-owned doors are a separate decision, ASM-17). */
const EXITING = { format: { not: 'group_owned' } } as const;
export const ATTRIBUTED = ['personal_link', 'consult_30d', 'appointment'];

export type RegionSummary = Awaited<ReturnType<typeof getRegionSummaries>>[number];

/**
 * Quarter to date by region, on the one window in lib/dates.ts. Direct revenue is the orders
 * placed inside the window; wholesale sell-in exists only by week, so it is the weekly rows
 * that overlap the window, each taken for its share (qtdShareOfRecordedWeek). Every QTD
 * revenue figure on a screen is one of these rows or their sum, so the national figure
 * always equals the sum of the regions'.
 */
export async function getQtdByRegion() {
  const [orders, weekly] = await Promise.all([
    db.order.groupBy({ by: ['regionId', 'channel'], where: { placedAt: qtdRange() }, _sum: { netUsd: true }, _count: true }),
    db.weeklyRegionMetric.findMany({ where: { weekStart: qtdWeekRange() }, select: { regionId: true, weekStart: true, sellInUsd: true } }),
  ]);
  return world.regions.map((cfg) => {
    const mine = orders.filter((x) => x.regionId === cfg.id);
    const channel = (c: string) => mine.find((x) => x.channel === c)?._sum.netUsd ?? 0;
    const ecommerceUsd = channel('ecommerce');
    const assistedUsd = channel('advisor_assisted');
    const boutiqueUsd = channel('boutique');
    return {
      regionId: cfg.id,
      ecommerceUsd,
      assistedUsd,
      boutiqueUsd,
      directUsd: ecommerceUsd + assistedUsd + boutiqueUsd,
      orders: mine.reduce((t, x) => t + x._count, 0),
      sellInUsd: Math.round(qtdSum(weekly.filter((w) => w.regionId === cfg.id), (w) => w.sellInUsd)),
    };
  });
}
export type RegionQtd = Awaited<ReturnType<typeof getQtdByRegion>>[number];

/** One row per region, in config order. Empty array when the world is not seeded. */
export async function getRegionSummaries() {
  const [regions, doors, staff, owners, qtdRows, pending] = await Promise.all([
    db.region.findMany(),
    db.door.groupBy({ by: ['regionId', 'status'], _count: true, _sum: { stockUnits: true, buybackUnits: true } }),
    db.staff.groupBy({ by: ['regionId'], _count: true, _avg: { readiness: true } }),
    db.door.groupBy({ by: ['regionId'], where: EXITING, _sum: { clientsKnown: true, clientsMigrated: true, clientsConsented: true } }),
    getQtdByRegion(),
    db.agentProposal.groupBy({ by: ['regionId'], where: { status: 'pending' }, _count: true }),
  ]);
  const byId = new Map(regions.map((r) => [r.id, r]));
  return world.regions.flatMap((cfg) => {
    const region = byId.get(cfg.id);
    if (!region) return [];
    const wave = world.waves.find((w) => w.wave === cfg.wave)!;
    const o = owners.find((x) => x.regionId === cfg.id);
    const known = o?._sum.clientsKnown ?? 0;
    const q = qtdRows.find((x) => x.regionId === cfg.id)!;
    const s = staff.find((x) => x.regionId === cfg.id);
    return [{
      id: cfg.id,
      name: cfg.name,
      wave,
      leadId: region.leadId,
      doorsByStatus: Object.fromEntries(doors.filter((d) => d.regionId === cfg.id).map((d) => [d.status, d._count])) as Record<string, number>,
      doors: cfg.doors,
      stockUnits: doors.filter((d) => d.regionId === cfg.id).reduce((t, d) => t + (d._sum.stockUnits ?? 0), 0),
      buybackUnits: doors.filter((d) => d.regionId === cfg.id).reduce((t, d) => t + (d._sum.buybackUnits ?? 0), 0),
      staff: s?._count ?? 0,
      /** Average readiness score of the region's people, against world.readinessGatePct (ASM-11). */
      readinessPct: s?._avg.readiness ?? 0,
      ownersKnown: known,
      ownersWithAdvisor: o?._sum.clientsMigrated ?? 0,
      ownersConsented: o?._sum.clientsConsented ?? 0,
      /** Owners from exiting doors with a named advisor, against world.clientCoverageGatePct (ASM-12). */
      coveragePct: known ? ((o?._sum.clientsMigrated ?? 0) / known) * 100 : 0,
      qtd: {
        ecommerceUsd: q.ecommerceUsd,
        assistedUsd: q.assistedUsd,
        boutiqueUsd: q.boutiqueUsd,
        directUsd: q.directUsd,
        orders: q.orders,
        sellInUsd: q.sellInUsd,
      },
      pendingProposals: pending.find((x) => x.regionId === cfg.id)?._count ?? 0,
    }];
  });
}

export async function getRegionSummary(regionId: string) {
  return (await getRegionSummaries()).find((r) => r.id === regionId) ?? null;
}

/** Weekly rows, oldest first: one region, or every region when no id is given. */
export function getRegionWeekly(regionId?: string) {
  return db.weeklyRegionMetric.findMany({
    where: regionId ? { regionId } : undefined,
    orderBy: [{ weekStart: 'asc' }, { regionId: 'asc' }],
  });
}

/** National weekly series for the crossover chart: sell-in against direct revenue. */
export async function getNationalWeekly() {
  const rows = await db.weeklyRegionMetric.groupBy({
    by: ['weekStart'],
    _sum: { sellInUsd: true, dtcEcomUsd: true, dtcAssistedUsd: true, boutiqueUsd: true, orders: true, newClients: true },
    orderBy: { weekStart: 'asc' },
  });
  const current = weekStart(asOf()).getTime();
  return rows.map((r) => ({
    weekStart: r.weekStart,
    sellInUsd: r._sum.sellInUsd ?? 0,
    directUsd: (r._sum.dtcEcomUsd ?? 0) + (r._sum.dtcAssistedUsd ?? 0) + (r._sum.boutiqueUsd ?? 0),
    orders: r._sum.orders ?? 0,
    newClients: r._sum.newClients ?? 0,
    /** The week of "today" holds only the days so far. */
    partial: r.weekStart.getTime() === current,
  }));
}

export function isSeeded(): Promise<boolean> {
  return db.region.count().then((n) => n > 0);
}
