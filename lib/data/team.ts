// The manager's view of people (PRD 5.4): the team table, one signal per person, and the
// person page. Track status comes from lib/talent.ts; the signal and the coaching plan are
// written by code from the data and labelled with the agent's name. They point; a person decides.
import { academyProgress, nextModule } from '@/lib/academy';
import { regionPhase, talent } from '@/lib/config';
import { asOf, formatDate } from '@/lib/dates';
import { db } from '@/lib/db';
import { count, pct } from '@/lib/format';
import { trackStatus } from '@/lib/labels';
import { payBridge } from '@/lib/talent';
import { getStaff, listStaff, type StaffListRow } from '@/lib/data/staff';
import { getTalent, type TalentRow } from '@/lib/data/talent';

const LEAD = 'regional_dtc_lead';

type CoachingPayload = { coach?: { id?: string; name?: string }; weeks?: number; sharedCreditPct?: number };
export type Coaching = {
  proposalId: string;
  status: string;
  coachId: string | null;
  coachName: string;
  /** The day the pairing was approved: the plan runs from here. Null while it awaits a decision. */
  since: Date | null;
  decidedBy: string | null;
  plannedWeeks: number | null;
  sharedCreditPct: number | null;
  title: string;
};
export type TeamMember = StaffListRow & {
  talent: TalentRow;
  /** Momentum against the previous monthly review: positive is rising. */
  momentumChange: number | null;
  coaching: Coaching | null;
  /** People this person coaches, with the day each pairing started. */
  coaches: { name: string; since: Date }[];
  signal: string;
  payBridge: ReturnType<typeof payBridge>;
};

const one = (n: number) => n.toFixed(1);
const signed = (n: number) => `${n > 0 ? 'up' : 'down'} ${count(Math.abs(n))}`;

/** The single most telling thing about a person, from their own figures. */
function signalOf(m: Omit<TeamMember, 'signal'>, team: Omit<TeamMember, 'signal'>[]): string {
  const now = m.talent.current;
  const before = m.talent.history.at(-2) ?? null;
  const benchmark = talent.scoring.consultConversionBenchmarkPct;
  const weeks = talent.scoring.readinessDeltaWeeks;
  const delta = now?.inputs.readinessDelta ?? 0;
  const peers = team.filter((t) => t.regionId === m.regionId && t.newRole !== LEAD);
  const tail = (text: string | null) => (text ? `; ${text}` : '');
  const notContacted = m.bookSize && m.neverContacted > 0 ? `${count(m.neverContacted)} of ${count(m.bookSize)} owners not yet contacted` : null;

  if (m.talent.roleFit.raise) {
    const converts = m.conversionPct !== null && m.conversionPct >= benchmark ? `converts ${pct(m.conversionPct)} of consults but holds ${one(m.consultsPerWeek)} a week` : null;
    return `Role-fit review open after ${count(m.talent.roleFit.offTrackReviews.length)} off-track reviews${tail(converts)}`;
  }
  if (m.coaching?.since && delta > 0) {
    return `Coached by ${m.coaching.coachName} since ${formatDate(m.coaching.since)}: readiness ${signed(delta)} in ${weeks} weeks${tail(notContacted)}`;
  }
  if (m.newRole === LEAD) {
    const onTrack = peers.filter((t) => t.talent.current?.status === 'on_track').length;
    return `Team at ${m.attainPct === null ? '—' : pct(m.attainPct)} of target; ${count(onTrack)} of ${count(peers.length)} on track`;
  }
  const withConsults = peers.filter((t) => t.conversionPct !== null);
  const lowest = [...withConsults].sort((a, b) => a.conversionPct! - b.conversionPct! || a.id.localeCompare(b.id))[0];
  const median = [...peers].map((t) => t.consultsPerWeek).sort((a, b) => a - b)[Math.floor(peers.length / 2)] ?? 0;
  if (lowest?.id === m.id && m.conversionPct! < benchmark && m.consultsPerWeek >= median) {
    return `Holds ${one(m.consultsPerWeek)} consults a week, the team's lowest close at ${pct(m.conversionPct!)}`;
  }
  const coaching = m.coaches.length ? `coaching ${m.coaches.map((c) => c.name).join(' and ')} since ${formatDate(m.coaches[0].since)}` : null;
  if (m.attainPct !== null && m.attainPct >= 100) return `${pct(m.attainPct)} of target${tail(coaching)}`;
  if (coaching) return `${coaching.charAt(0).toUpperCase()}${coaching.slice(1)}${tail(m.attainPct === null ? null : `${pct(m.attainPct)} of target`)}`;
  if (now && before?.inTransition && now.status !== before.status) {
    return `${trackStatus(before.status).label} to ${trackStatus(now.status).label} at the ${formatDate(now.reviewDate).slice(0, 3)} review`;
  }
  if (m.newRole === 'client_advisor' && regionPhase(m.regionId) !== 'open' && m.doorVisitsPerWeek > m.consultsPerWeek) {
    return `${one(m.doorVisitsPerWeek)} door visits a week against ${one(m.consultsPerWeek)} consults`;
  }
  if (notContacted) return notContacted;
  return delta === 0 ? `Readiness ${count(m.readiness)}, unchanged in ${weeks} weeks` : `Readiness ${count(m.readiness)}, ${signed(delta)} in ${weeks} weeks`;
}

/** Everyone (or one region's people) with track status, coaching and one signal each. */
export async function getTeam(regionId?: string): Promise<TeamMember[]> {
  const [rows, talentRows, proposals] = await Promise.all([
    listStaff(regionId),
    getTalent(regionId),
    db.agentProposal.findMany({ where: { agent: 'coaching', status: { not: 'rejected' } }, orderBy: { createdAt: 'desc' } }),
  ]);
  const talentOf = new Map(talentRows.map((t) => [t.staff.id, t]));
  const coachingOf = (staffId: string): Coaching | null => {
    const p = proposals.find((x) => x.staffId === staffId);
    if (!p) return null;
    const payload = (p.payload ?? {}) as CoachingPayload;
    return {
      proposalId: p.id,
      status: p.status,
      coachId: payload.coach?.id ?? null,
      coachName: payload.coach?.name ?? 'a colleague',
      since: p.status === 'approved' ? p.decidedAt : null,
      decidedBy: p.decidedBy,
      plannedWeeks: payload.weeks ?? null,
      sharedCreditPct: payload.sharedCreditPct ?? null,
      title: p.title,
    };
  };
  const nameOf = new Map(rows.map((r) => [r.id, r.name]));
  const base = rows.flatMap((s) => {
    const t = talentOf.get(s.id);
    if (!t) return [];
    const now = t.current;
    const before = t.history.at(-2) ?? null;
    const coaches = proposals
      .filter((p) => p.status === 'approved' && p.decidedAt && (p.payload as CoachingPayload | null)?.coach?.id === s.id && p.staffId)
      .map((p) => ({ name: nameOf.get(p.staffId!) ?? p.staffId!, since: p.decidedAt! }))
      .sort((a, b) => a.since.getTime() - b.since.getTime());
    return [{ ...s, talent: t, momentumChange: now && before ? Math.round((now.momentum - before.momentum) * 10) / 10 : null, coaching: coachingOf(s.id), coaches, payBridge: payBridge(s.regionId) }];
  });
  return base.map((m) => ({ ...m, signal: signalOf(m, base) }));
}

export type PlanStep = { title: string; detail: string };

/** One person: everything on the person page. */
export async function getPerson(id: string) {
  const detail = await getStaff(id);
  if (!detail) return null;
  const { staff } = detail;
  const [team, sessions, uncontacted] = await Promise.all([
    getTeam(staff.regionId),
    db.activity.count({ where: { staffId: id, type: 'coaching', at: { lt: asOf() } } }),
    db.client.groupBy({ by: ['originDoorId'], where: { advisorId: id, status: 'assigned', originDoorId: { not: null } }, _count: true }),
  ]);
  const member = team.find((m) => m.id === id);
  if (!member) return null;
  const topDoorId = [...uncontacted].sort((a, b) => b._count - a._count || String(a.originDoorId).localeCompare(String(b.originDoorId)))[0];
  const topDoor = topDoorId?.originDoorId ? await db.door.findUnique({ where: { id: topDoorId.originDoorId } }) : null;
  const coach = member.coaching?.coachId ? (team.find((m) => m.id === member.coaching!.coachId) ?? null) : null;
  const modules = academyProgress(staff.newRole, staff.academyPct);
  const upcoming = nextModule(staff.newRole, staff.academyPct);
  const coachingWeek = (w: { weekStart: Date }) => (member.coaching?.since ? w.weekStart.getTime() >= member.coaching.since.getTime() : false);
  const readinessAtStart = member.coaching?.since ? (detail.weekly.filter((w) => !coachingWeek(w)).at(-1)?.readiness ?? null) : null;

  // The plan: where this person's own figures say the next gain is. Written by code, read by a manager.
  const steps: PlanStep[] = [];
  const who = coach?.name ?? member.coaching?.coachName ?? null;
  if (member.neverContacted > 0 && topDoor) {
    steps.push({
      title: `Reach the ${count(member.neverContacted)} assigned owners not yet contacted`,
      detail: `${count(topDoorId._count)} of them bought at ${topDoor.name}, ${topDoor.city}${topDoor.exitDate ? `, which exits on ${formatDate(topDoor.exitDate)}` : ''}. Start there${who ? `, with ${who} on the first calls` : ''}.`,
    });
  }
  if (coach && coach.consultsPerWeek > member.consultsPerWeek) {
    const strong = member.conversionPct !== null && member.conversionPct >= talent.scoring.consultConversionBenchmarkPct;
    steps.push({
      title: `Hold more consults: ${member.consultsPerWeek.toFixed(1)} a week against ${coach.name}'s ${coach.consultsPerWeek.toFixed(1)}`,
      detail: strong
        ? `${pct(member.conversionPct!)} of the consults held end in a purchase, above the ${pct(talent.scoring.consultConversionBenchmarkPct)} benchmark. The gap is the number of consults, not the close.`
        : `Sit in on ${coach.name}'s consults, then hold the next ones with ${coach.name} listening.`,
    });
  }
  if (staff.newRole === 'client_advisor' && regionPhase(staff.regionId) !== 'open' && member.doorVisitsPerWeek > member.consultsPerWeek) {
    steps.push({
      title: `Turn door visits into introductions: ${member.doorVisitsPerWeek.toFixed(1)} visits a week to dealers`,
      detail: 'Each visit to a door on notice is a chance to be introduced to its owners before it exits. Log the introduction, not the visit.',
    });
  }
  if (coach && coach.adoptionPct > staff.adoptionPct) {
    steps.push({
      title: `Log every contact in the clienteling app: adoption ${pct(staff.adoptionPct)} against ${coach.name}'s ${pct(coach.adoptionPct)}`,
      detail: 'Contacts that are not logged do not count toward attributed revenue or book coverage.',
    });
  }
  if (upcoming) {
    const done = modules.filter((m) => m.state === 'completed').length;
    steps.push({
      title: `Finish ${upcoming.module.id}: ${upcoming.module.name}`,
      detail: `Academy at ${pct(staff.academyPct)}: ${count(done)} of ${count(modules.length)} modules complete.`,
    });
  }

  return {
    ...detail,
    member,
    team,
    coach,
    coachingSessions: sessions,
    readinessAtStart,
    planSteps: steps.slice(0, 4),
    modules,
    pending: detail.proposals.filter((p) => p.status === 'pending'),
  };
}
export type PersonDetail = NonNullable<Awaited<ReturnType<typeof getPerson>>>;
