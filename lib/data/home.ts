// Home reads, one per persona (PRD 5.1). The morning brief is written by code from the data
// and labelled with the agent's name; it proposes where to look, it decides nothing.
import { world } from '@/lib/config';
import { addDays, asOf, formatDate, isoDate, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';
import { expectedUsd } from '@/lib/economics';
import { gateStatus } from '@/lib/gate';
import { listClients } from '@/lib/data/clients';
import { listProposals } from '@/lib/data/proposals';
import { getRegionSummary } from '@/lib/data/regions';
import { getUpcomingConsults, listStaff } from '@/lib/data/staff';

const EXITING_DOOR = { status: 'winding_down' } as const;

/** National figures for the VP strip. */
export async function getNationalKpis() {
  const yearAgo = addDays(asOf(), -365);
  const [staff, known, consented, scanned, active] = await Promise.all([
    db.staff.aggregate({ _avg: { readiness: true }, _count: true }),
    db.client.count({ where: { originDoorId: { not: null } } }),
    db.client.count({ where: { originDoorId: { not: null }, consent: 'opted_in' } }),
    db.client.count({ where: { originDoorId: { not: null }, watchIdScanned: true } }),
    // B02: owners who bought or were in contact in the last 12 months.
    db.client.count({ where: { OR: [{ lastPurchase: { gte: yearAgo } }, { lastContact: { gte: yearAgo } }] } }),
  ]);
  return { readinessPct: staff._avg.readiness ?? 0, staff: staff._count, ownersKnown: known, ownersConsented: consented, ownersScanned: scanned, activeClients: active };
}

export type BriefAction = { rank: number; title: string; detail: string; impactUsd: number | null; href: string; record: string };

/** Three ranked actions for a regional lead, largest expected revenue at stake first. */
export async function getMorningBrief(regionId: string): Promise<BriefAction[]> {
  const [summary, unassigned, unassignedByDoor, neverContacted, buybacks, staff] = await Promise.all([
    getRegionSummary(regionId),
    db.client.aggregate({ where: { regionId, advisorId: null, originDoor: EXITING_DOOR }, _count: true, _sum: { propensity: true } }),
    db.client.groupBy({ by: ['originDoorId'], where: { regionId, advisorId: null, originDoor: EXITING_DOOR }, _count: true }),
    db.client.groupBy({
      by: ['advisorId', 'originDoorId'],
      where: { regionId, status: 'assigned', advisorId: { not: null }, originDoor: EXITING_DOOR },
      _count: true,
      _sum: { propensity: true },
    }),
    listProposals({ regionId, agent: 'stock_buyback', status: 'pending' }),
    db.staff.findMany({ where: { regionId }, orderBy: [{ readiness: 'asc' }, { id: 'asc' }] }),
  ]);
  if (!summary) return [];
  const doorIds = [...new Set([...unassignedByDoor.map((d) => d.originDoorId), ...neverContacted.map((d) => d.originDoorId)])].filter((x): x is string => !!x);
  const doors = new Map((await db.door.findMany({ where: { id: { in: doorIds } } })).map((d) => [d.id, d]));
  const actions: Omit<BriefAction, 'rank'>[] = [];
  const gate = gateStatus(summary);

  if (!gate.coverageOk && unassigned._count > 0) {
    const need = Math.ceil((world.clientCoverageGatePct / 100) * summary.ownersKnown) - summary.ownersWithAdvisor;
    const top = [...unassignedByDoor].sort((a, b) => b._count - a._count || String(a.originDoorId).localeCompare(String(b.originDoorId)))[0];
    const door = doors.get(top.originDoorId!)!;
    actions.push({
      title: `Name an advisor for ${need} more owners to reach the coverage gate`,
      detail: `${unassigned._count} owners from doors on notice have no named advisor: coverage ${summary.coveragePct.toFixed(1)}% against ${world.clientCoverageGatePct}%. ${door.name}, ${door.city} holds ${top._count} of them.`,
      impactUsd: expectedUsd(unassigned._sum.propensity ?? 0),
      href: `/transition/${door.id}`,
      record: door.id,
    });
  }

  const byAdvisor = new Map<string, { owners: number; propensity: number }>();
  for (const g of neverContacted) {
    const e = byAdvisor.get(g.advisorId!) ?? { owners: 0, propensity: 0 };
    e.owners += g._count;
    e.propensity += g._sum.propensity ?? 0;
    byAdvisor.set(g.advisorId!, e);
  }
  const worst = [...byAdvisor.entries()].sort((a, b) => b[1].owners - a[1].owners || a[0].localeCompare(b[0]))[0];
  if (worst) {
    const person = staff.find((s) => s.id === worst[0]);
    const top = neverContacted.filter((g) => g.advisorId === worst[0]).sort((a, b) => b._count - a._count || String(a.originDoorId).localeCompare(String(b.originDoorId)))[0];
    const door = doors.get(top.originDoorId!)!;
    if (person && door.exitDate) {
      actions.push({
        title: `${person.name} has ${worst[1].owners} assigned owners who have never been contacted`,
        detail: `${top._count} bought at ${door.name}, ${door.city}, which exits on ${formatDate(door.exitDate)}.`,
        impactUsd: expectedUsd(worst[1].propensity),
        href: `/transition/${door.id}`,
        record: door.id,
      });
    }
  }

  const buyback = buybacks[0];
  if (buyback?.doorId) {
    actions.push({ title: buyback.title, detail: buyback.summary, impactUsd: buyback.impactUsd, href: `/transition/${buyback.doorId}`, record: buyback.doorId });
  }

  if (!gate.readinessOk) {
    const below = staff.filter((s) => s.readiness < world.readinessGatePct).slice(0, 2);
    actions.push({
      title: `Readiness ${summary.readinessPct.toFixed(1)}% against ${world.readinessGatePct}%`,
      detail: `${below.map((s) => `${s.name} (${s.readiness})`).join(' and ')} are furthest below the gate.`,
      impactUsd: null,
      href: '/team',
      record: summary.name,
    });
  }

  return actions
    .sort((a, b) => (b.impactUsd ?? -1) - (a.impactUsd ?? -1))
    .slice(0, 3)
    .map((a, i) => ({ ...a, rank: i + 1 }));
}

/** An advisor's day: follow-ups owed, consults booked, waitlisted clients whose watch is in stock, owners never contacted. */
export async function getAdvisorToday(staffId: string) {
  const [activities, consults, waitlisted, products, neverContacted, weekly, row] = await Promise.all([
    db.activity.findMany({
      where: { staffId, clientId: { not: null }, at: { lt: asOf() } },
      orderBy: { at: 'desc' },
      select: { at: true, clientId: true, type: true, outcome: true, client: { select: { id: true, firstName: true, lastName: true, channelPref: true, propensity: true } } },
    }),
    getUpcomingConsults(staffId),
    db.client.findMany({
      where: { advisorId: staffId, waitlistRef: { not: null } },
      orderBy: [{ propensity: 'desc' }, { id: 'asc' }],
      select: { id: true, firstName: true, lastName: true, waitlistRef: true, propensity: true },
    }),
    db.product.findMany(),
    listClients({ advisorId: staffId, view: 'exiting_not_contacted', take: 8 }),
    db.weeklyStaffMetric.findMany({
      where: { staffId, weekStart: { lt: weekStart(asOf()) } },
      orderBy: { weekStart: 'asc' },
      select: { weekStart: true, doorVisits: true, consultsHeld: true },
    }),
    db.staff.findUnique({ where: { id: staffId } }).then((s) => (s ? listStaff(s.regionId).then((rows) => rows.find((r) => r.id === staffId) ?? null) : null)),
  ]);
  // A call is due when the client's most recent contact ended with a request to be contacted again.
  const seen = new Set<string>();
  const callsDue = activities
    .filter((a) => (seen.has(a.clientId!) ? false : (seen.add(a.clientId!), true)))
    .filter((a) => a.outcome === 'follow_up')
    .reverse();
  const stock = new Map(products.map((p) => [p.ref, p]));
  const arrivals = waitlisted
    .map((c) => ({ ...c, product: stock.get(c.waitlistRef!) ?? null }))
    .filter((c) => c.product && c.product.dtcStock > 0);
  return { person: row, callsDue, consults, arrivals, waitlisted: waitlisted.length, neverContacted, weekly };
}
export type AdvisorToday = Awaited<ReturnType<typeof getAdvisorToday>>;

/** Change lead: stage counts by region, weekly average readiness by region, and the attrition-risk list. */
export async function getChangeHome() {
  const [staff, weekly] = await Promise.all([
    db.staff.findMany({ orderBy: [{ readiness: 'asc' }, { id: 'asc' }], include: { region: { select: { name: true } } } }),
    db.weeklyStaffMetric.findMany({
      where: { weekStart: { lt: weekStart(asOf()) } },
      orderBy: { weekStart: 'asc' },
      select: { staffId: true, weekStart: true, readiness: true },
    }),
  ]);
  const regionOf = new Map(staff.map((s) => [s.id, s.regionId]));
  const sums = new Map<string, Map<string, { total: number; n: number }>>();
  for (const w of weekly) {
    const region = regionOf.get(w.staffId);
    if (!region) continue;
    const weeks = sums.get(region) ?? new Map<string, { total: number; n: number }>();
    const k = isoDate(w.weekStart);
    const e = weeks.get(k) ?? { total: 0, n: 0 };
    e.total += w.readiness;
    e.n += 1;
    weeks.set(k, e);
    sums.set(region, weeks);
  }
  const regions = world.regions.map((r) => {
    const team = staff.filter((s) => s.regionId === r.id);
    const trend = [...(sums.get(r.id) ?? new Map<string, { total: number; n: number }>()).entries()].map(([week, e]) => ({ week, readiness: e.total / e.n }));
    return {
      id: r.id,
      name: r.name,
      wave: r.wave,
      people: team.length,
      readinessPct: team.length ? team.reduce((t, s) => t + s.readiness, 0) / team.length : 0,
      stages: Object.fromEntries(['resisting', 'learning', 'practicing', 'champion'].map((st) => [st, team.filter((s) => s.stage === st).length])) as Record<string, number>,
      trend,
    };
  });
  const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const atRisk = staff.filter((s) => s.attritionRisk !== 'low').sort((a, b) => order[a.attritionRisk] - order[b.attritionRisk] || a.readiness - b.readiness || a.id.localeCompare(b.id));
  return { regions, atRisk, staff: staff.length };
}
