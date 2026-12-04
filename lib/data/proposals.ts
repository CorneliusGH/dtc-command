// Agent proposals. Reads only: decisions are server actions that re-check the session
// and write an AuditEvent. There is no auto-approve path.
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';

export type ProposalStatus = 'pending' | 'approved' | 'rejected';
export type ProposalFilters = { status?: ProposalStatus; agent?: string; regionId?: string; staffId?: string; doorId?: string; clientId?: string };

const CONFIDENCE_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Proposals by status (and other filters), ordered by impact then confidence. Every group is returned. */
export async function listProposals(filters: ProposalFilters = {}) {
  const where: Prisma.AgentProposalWhereInput = { ...filters };
  const rows = await db.agentProposal.findMany({ where });
  return rows.sort(
    (a, b) =>
      (b.impactUsd ?? -1) - (a.impactUsd ?? -1) ||
      (CONFIDENCE_ORDER[a.confidence] ?? 9) - (CONFIDENCE_ORDER[b.confidence] ?? 9) ||
      a.id.localeCompare(b.id),
  );
}
export type ProposalRow = Awaited<ReturnType<typeof listProposals>>[number];

/** The queue grouped by agent, in a stable agent order. A group is never dropped for being small. */
export async function listProposalsByAgent(filters: ProposalFilters = {}) {
  const rows = await listProposals(filters);
  const groups = new Map<string, ProposalRow[]>();
  for (const r of rows) groups.set(r.agent, [...(groups.get(r.agent) ?? []), r]);
  return [...groups.entries()]
    .map(([agent, proposals]) => ({ agent, proposals, impactUsd: proposals.reduce((t, p) => t + (p.impactUsd ?? 0), 0) }))
    .sort((a, b) => b.impactUsd - a.impactUsd || a.agent.localeCompare(b.agent));
}

/** Counts by status and by agent, for tabs and badges. */
export async function countProposals(regionId?: string) {
  const rows = await db.agentProposal.groupBy({ by: ['status', 'agent'], where: { regionId }, _count: true });
  const byStatus: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
  const byAgent: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + r._count;
    (byAgent[r.agent] ??= {})[r.status] = r._count;
  }
  return { byStatus, byAgent };
}

export async function getProposal(id: string) {
  const proposal = await db.agentProposal.findUnique({ where: { id } });
  if (!proposal) return null;
  const [staff, door, client, region] = await Promise.all([
    proposal.staffId ? db.staff.findUnique({ where: { id: proposal.staffId } }) : null,
    proposal.doorId ? db.door.findUnique({ where: { id: proposal.doorId } }) : null,
    proposal.clientId ? db.client.findUnique({ where: { id: proposal.clientId } }) : null,
    proposal.regionId ? db.region.findUnique({ where: { id: proposal.regionId } }) : null,
  ]);
  return { proposal, staff, door, client, region };
}
