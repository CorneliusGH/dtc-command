// The inputs for lib/talent.ts, read from the database. Status history is derived from
// WeeklyStaffMetric at each monthly review date; nothing is stored (PRD 5.4a).
import type { Stage } from '@/lib/config';
import { isoDate } from '@/lib/dates';
import { db } from '@/lib/db';
import { reviewHistory, roleFit, type TalentPerson } from '@/lib/talent';

const LEAD = 'regional_dtc_lead';

export async function getTalent(regionId?: string) {
  const [staff, weekly, book, coaching] = await Promise.all([
    db.staff.findMany({ orderBy: { id: 'asc' } }),
    db.weeklyStaffMetric.findMany({
      orderBy: { weekStart: 'asc' },
      select: { staffId: true, weekStart: true, attributedUsd: true, consultsHeld: true, conversions: true, readiness: true },
    }),
    db.client.groupBy({ by: ['advisorId', 'status'], where: { advisorId: { not: null } }, _count: true }),
    db.agentProposal.findMany({ where: { agent: 'coaching', status: 'approved' }, select: { staffId: true, decidedAt: true } }),
  ]);
  const weeksOf = new Map<string, typeof weekly>();
  for (const w of weekly) weeksOf.set(w.staffId, [...(weeksOf.get(w.staffId) ?? []), w]);
  const coverage = (ids: string[]) => {
    const mine = book.filter((b) => ids.includes(b.advisorId!));
    const total = mine.reduce((t, b) => t + b._count, 0);
    const never = mine.filter((b) => b.status === 'assigned').reduce((t, b) => t + b._count, 0);
    return total ? ((total - never) / total) * 100 : null;
  };

  return staff
    .filter((s) => !regionId || s.regionId === regionId)
    .map((s) => {
      // A lead is scored on the team's direct figures and their own readiness.
      const team = s.newRole === LEAD ? staff.filter((t) => t.regionId === s.regionId && t.newRole !== LEAD) : [s];
      const own = weeksOf.get(s.id) ?? [];
      const rows = team.map((t) => weeksOf.get(t.id) ?? []);
      const person: TalentPerson = {
        id: s.id,
        regionId: s.regionId,
        stage: s.stage as Stage,
        adoptionPct: s.adoptionPct,
        academyPct: s.academyPct,
        targetQtd: s.targetQtd,
        bookCoveragePct: coverage(team.map((t) => t.id)),
        weeks: own.map((w, i) => ({
          weekStart: isoDate(w.weekStart),
          attributedUsd: rows.reduce((t, r) => t + (r[i]?.attributedUsd ?? 0), 0),
          consultsHeld: rows.reduce((t, r) => t + (r[i]?.consultsHeld ?? 0), 0),
          conversions: rows.reduce((t, r) => t + (r[i]?.conversions ?? 0), 0),
          readiness: w.readiness,
        })),
      };
      const history = reviewHistory(person);
      const since = coaching.find((c) => c.staffId === s.id)?.decidedAt;
      return { staff: s, history, current: history.at(-1) ?? null, roleFit: roleFit(person, history, since ? isoDate(since) : null) };
    });
}
export type TalentRow = Awaited<ReturnType<typeof getTalent>>[number];
