// The Organization view (PRD 5.4a): the chart, the talent grid, the roll-up against the
// previous monthly review, and the role-fit reviews with their evidence. Scores come from
// lib/talent.ts through getTeam; nothing here is stored except a leader's recorded outcome.
import type { Prisma } from '@prisma/client';
import { defaultPersona, personaById, regionById, talent, world } from '@/lib/config';
import { asOf } from '@/lib/dates';
import { db } from '@/lib/db';
import { getTeam, type TeamMember } from '@/lib/data/team';
import type { TalentScore, TrackStatus } from '@/lib/talent';

const LEAD = 'regional_dtc_lead';
const AGENT = 'talent_review';
const RANK: Record<TrackStatus, number> = { off_track: 0, watch: 1, on_track: 2 };

export type ShareRow = {
  id: string;
  people: number;
  onTrack: number;
  watch: number;
  offTrack: number;
  /** On-track share at the latest review, in percent. Null when nobody has been reviewed. */
  sharePct: number | null;
  /** The same share at the review before; null when there was none. */
  previousSharePct: number | null;
  /** Latest share minus the previous one, in percentage points. */
  changePts: number | null;
};
export type Mover = { member: TeamMember; from: TalentScore; to: TalentScore; direction: 'up' | 'down' };
type ReviewPayload = { selectedOutcome?: string | null };
export type RoleFitCase = {
  member: TeamMember;
  proposal: {
    id: string;
    status: string;
    createdAt: Date;
    outcome: string | null;
    note: string | null;
    decidedBy: string | null;
    decidedAt: Date | null;
  } | null;
};

/** The review before the latest, when it counts: a review held before the region's notice has no track status. */
const previousOf = (m: TeamMember) => {
  const p = m.talent.history.at(-2);
  return p?.inTransition ? p : null;
};

function share(id: string, members: TeamMember[]): ShareRow {
  const now = members.flatMap((m) => (m.talent.current ? [m.talent.current.status] : []));
  const before = members.flatMap((m) => {
    const p = previousOf(m);
    return p ? [p.status] : [];
  });
  const of = (list: TrackStatus[], status: TrackStatus) => list.filter((s) => s === status).length;
  const sharePct = now.length ? (of(now, 'on_track') / now.length) * 100 : null;
  const previousSharePct = before.length ? (of(before, 'on_track') / before.length) * 100 : null;
  return {
    id,
    people: members.length,
    onTrack: of(now, 'on_track'),
    watch: of(now, 'watch'),
    offTrack: of(now, 'off_track'),
    sharePct,
    previousSharePct,
    changePts: sharePct === null || previousSharePct === null ? null : sharePct - previousSharePct,
  };
}

/** Everything on /org. Filters are applied by the page; the roll-up is always national. */
export async function getOrg() {
  const [team, proposals] = await Promise.all([
    getTeam(),
    db.agentProposal.findMany({ where: { agent: AGENT }, orderBy: { createdAt: 'desc' } }),
  ]);
  const reviewed = team.find((m) => m.talent.current);
  const roles = [...new Set(team.map((m) => m.newRole))];

  const movers: Mover[] = team
    .flatMap((m) => {
      const to = m.talent.current;
      const from = previousOf(m);
      if (!to || !from || to.status === from.status) return [];
      return [{ member: m, from, to, direction: RANK[to.status] > RANK[from.status] ? ('up' as const) : ('down' as const) }];
    })
    .sort((a, b) => a.direction.localeCompare(b.direction) || a.member.regionId.localeCompare(b.member.regionId) || a.member.id.localeCompare(b.member.id));

  const reviews: RoleFitCase[] = team
    .filter((m) => m.talent.roleFit.raise)
    .map((member) => {
      const p = proposals.find((x) => x.staffId === member.id);
      return {
        member,
        proposal: p
          ? {
              id: p.id,
              status: p.status,
              createdAt: p.createdAt,
              outcome: ((p.payload ?? {}) as ReviewPayload).selectedOutcome ?? null,
              note: p.note,
              decidedBy: p.decidedBy,
              decidedAt: p.decidedAt,
            }
          : null,
      };
    });

  return {
    vp: personaById('vp') ?? defaultPersona,
    team,
    regions: world.regions.map((region) => ({
      region,
      lead: team.find((m) => m.regionId === region.id && m.newRole === LEAD) ?? null,
      members: team.filter((m) => m.regionId === region.id && m.newRole !== LEAD),
    })),
    roles,
    reviewDate: reviewed?.talent.current?.reviewDate ?? null,
    previousReviewDate: reviewed ? (previousOf(reviewed)?.reviewDate ?? null) : null,
    national: share('national', team),
    byRegion: world.regions.map((r) => share(r.id, team.filter((m) => m.regionId === r.id))),
    byRole: roles.map((r) => share(r, team.filter((m) => m.newRole === r))),
    movers,
    reviews,
  };
}
export type Org = Awaited<ReturnType<typeof getOrg>>;

export type RoleFitDecision = { proposalId: string; outcome: string; note: string; decidedBy: string; actor: string; persona: string };

/**
 * Record a leader's outcome on a role-fit review: decides the talent_review proposal and
 * writes the AuditEvent in one transaction. Returns false when the proposal is not an open
 * role-fit review. The outcome is a record of the decision; nothing changes a person's role
 * or pay here, and none may before their pay bridge ends.
 */
export async function decideRoleFitReview(d: RoleFitDecision): Promise<boolean> {
  if (!talent.roleFitReview.outcomes.includes(d.outcome)) return false;
  return db.$transaction(async (tx) => {
    const proposal = await tx.agentProposal.findUnique({ where: { id: d.proposalId } });
    if (!proposal || proposal.agent !== AGENT || proposal.status !== 'pending' || !proposal.staffId) return false;
    const staff = await tx.staff.findUnique({ where: { id: proposal.staffId } });
    if (!staff || !regionById(staff.regionId)) return false;
    const payload = { ...((proposal.payload ?? {}) as Prisma.JsonObject), selectedOutcome: d.outcome };
    const changed = await tx.agentProposal.updateMany({
      where: { id: proposal.id, status: 'pending' },
      data: { status: 'decided', payload, note: d.note, decidedBy: d.decidedBy, decidedAt: asOf() },
    });
    if (changed.count !== 1) return false;
    await tx.auditEvent.create({
      data: {
        actor: d.actor,
        action: 'role_fit_outcome_recorded',
        entity: 'AgentProposal',
        entityId: proposal.id,
        detail: {
          agent: AGENT,
          title: proposal.title,
          staffId: staff.id,
          staffName: staff.name,
          outcome: d.outcome,
          note: d.note,
          decidedBy: d.decidedBy,
          persona: d.persona,
          payBridgeEnd: String((proposal.payload as Prisma.JsonObject | null)?.payBridgeEnd ?? ''),
        },
      },
    });
    return true;
  });
}
