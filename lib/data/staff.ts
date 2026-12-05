// Field staff: the team table and the person detail.
import { talent, world } from '@/lib/config';
import { asOf, addDays, qtdRange, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';
import { ATTRIBUTED } from '@/lib/data/regions';

const NEVER_CONTACTED = 'assigned';
/** "Recent" on the team table and the advisor's targets: the same trailing full weeks the monthly review reads. */
export const RECENT_FULL_WEEKS = talent.scoring.trailingWeeks;

/** The team table: every person (or one region's), with QTD attributed revenue and recent direct activity. */
export async function listStaff(regionId?: string) {
  const fullWeeksFrom = addDays(weekStart(asOf()), -RECENT_FULL_WEEKS * 7);
  const thisWeek = weekStart(asOf());
  const [staff, qtd, recent, book] = await Promise.all([
    db.staff.findMany({ where: { regionId }, orderBy: { id: 'asc' } }),
    db.order.groupBy({
      by: ['advisorId'],
      where: { advisorId: { not: null }, attribution: { in: ATTRIBUTED }, placedAt: qtdRange() },
      _sum: { netUsd: true },
      _count: true,
    }),
    db.weeklyStaffMetric.groupBy({
      by: ['staffId'],
      where: { weekStart: { gte: fullWeeksFrom, lt: thisWeek } },
      _sum: { consultsHeld: true, consultsBooked: true, conversions: true, outreach: true, doorVisits: true, attributedUsd: true },
    }),
    db.client.groupBy({ by: ['advisorId', 'status'], where: { advisorId: { not: null } }, _count: true }),
  ]);
  return staff.map((s) => {
    // A lead carries the team's target, so their attributed figure is the team's.
    const ids = s.newRole === 'regional_dtc_lead' ? staff.filter((t) => t.regionId === s.regionId).map((t) => t.id) : [s.id];
    const mineQtd = qtd.filter((x) => ids.includes(x.advisorId!));
    const q = { _sum: { netUsd: mineQtd.reduce((t, x) => t + (x._sum.netUsd ?? 0), 0) }, _count: mineQtd.reduce((t, x) => t + x._count, 0) };
    const r = recent.find((x) => x.staffId === s.id)?._sum;
    const held = r?.consultsHeld ?? 0;
    const mine = book.filter((b) => b.advisorId === s.id);
    const neverContacted = mine.find((b) => b.status === NEVER_CONTACTED)?._count ?? 0;
    return {
      ...s,
      attributedQtd: q._sum.netUsd,
      attributedOrdersQtd: q._count,
      attainPct: s.targetQtd ? (q._sum.netUsd / s.targetQtd) * 100 : null,
      /** Averages over the last RECENT_FULL_WEEKS full weeks. */
      consultsPerWeek: held / RECENT_FULL_WEEKS,
      outreachPerWeek: (r?.outreach ?? 0) / RECENT_FULL_WEEKS,
      doorVisitsPerWeek: (r?.doorVisits ?? 0) / RECENT_FULL_WEEKS,
      conversionPct: held ? ((r?.conversions ?? 0) / held) * 100 : null,
      neverContacted,
      bookCoveragePct: s.bookSize ? ((s.bookSize - neverContacted) / s.bookSize) * 100 : null,
    };
  });
}
export type StaffListRow = Awaited<ReturnType<typeof listStaff>>[number];

/** One person: weekly history (all weeks), book by status, recent activity, proposals and coaching plan. */
export async function getStaff(id: string) {
  const staff = await db.staff.findUnique({ where: { id }, include: { region: true } });
  if (!staff) return null;
  const [weekly, book, activities, proposals, doors, listRow] = await Promise.all([
    db.weeklyStaffMetric.findMany({ where: { staffId: id }, orderBy: { weekStart: 'asc' } }),
    db.client.groupBy({ by: ['status'], where: { advisorId: id }, _count: true, _sum: { lifetimeValue: true } }),
    db.activity.findMany({
      where: { staffId: id, at: { lt: asOf() } },
      orderBy: { at: 'desc' },
      take: 60,
      include: { client: { select: { id: true, firstName: true, lastName: true } } },
    }),
    db.agentProposal.findMany({ where: { staffId: id }, orderBy: { createdAt: 'desc' } }),
    db.door.findMany({ where: { accountExecId: id }, orderBy: { annualSellIn: 'desc' } }),
    listStaff(staff.regionId).then((rows) => rows.find((r) => r.id === id) ?? null),
  ]);
  const coaching = proposals.find((p) => p.agent === 'coaching' && p.status === 'approved') ?? null;
  return {
    staff,
    summary: listRow,
    weekly,
    bookByStatus: Object.fromEntries(book.map((b) => [b.status, { clients: b._count, lifetimeValue: b._sum.lifetimeValue ?? 0 }])) as Record<string, { clients: number; lifetimeValue: number }>,
    recentActivity: activities,
    proposals,
    /** The approved coaching pairing, if any: the plan started when it was approved. */
    coaching,
    formerDoors: doors,
    payBridgeQuarters: world.compBridgeQuarters,
  };
}
export type StaffDetail = NonNullable<Awaited<ReturnType<typeof getStaff>>>;

/** Names and roles only, for selectors. */
export function listStaffNames(regionId?: string) {
  return db.staff.findMany({ where: { regionId }, orderBy: [{ regionId: 'asc' }, { id: 'asc' }], select: { id: true, name: true, newRole: true, regionId: true } });
}

export function getStaffByName(name: string) {
  return db.staff.findFirst({ where: { name } });
}

/** Today's list for an advisor: consults booked from today on, soonest first. */
export function getUpcomingConsults(staffId: string) {
  return db.activity.findMany({
    where: { staffId, at: { gte: asOf() }, outcome: 'booked' },
    orderBy: { at: 'asc' },
    include: { client: { select: { id: true, firstName: true, lastName: true, propensity: true } } },
  });
}
