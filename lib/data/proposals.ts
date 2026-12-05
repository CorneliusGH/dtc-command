// Agent proposals. Reads only: decisions are server actions that re-check the session
// and write an AuditEvent. There is no auto-approve path.
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { portal, research, type Persona } from '@/lib/config';
import { asOf, formatDate, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';
import { newBatchId } from '@/lib/data/audit';
import { draftChannel } from '@/lib/outreach';

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'decided';
/** A talent review is not decided in the console: a leader records its outcome on the Organization page. */
export const TALENT_REVIEW = 'talent_review';
/** Activities written when a proposal is approved carry these ID prefixes, so a demo reset can find them. */
export const LOGGED_DRAFT_PREFIX = 'AL-';
export const DECISION_ACTIVITY_PREFIX = 'AD-';
export type ProposalFilters = { status?: ProposalStatus | { not: ProposalStatus }; agent?: string; regionId?: string; staffId?: string; doorId?: string; clientId?: string };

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
  const byStatus: Record<string, number> = { pending: 0, approved: 0, rejected: 0, decided: 0 };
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

// ---------- decisions ----------
// A person approves or rejects each proposal. Nothing here runs without one: there is no
// auto-approve path, flag or threshold. Each decision is one transaction: the proposal, the
// downstream change it stands for, and the AuditEvent.

type OutreachPayload = { advisor?: { id?: string; name?: string }; owners?: Array<{ clientId: string; name: string; channel?: string; draft?: string }> };
type BuybackPayload = { unitsLeftAtExit?: number };
type AllocationPayload = { product?: { name?: string }; clients?: Array<{ clientId: string }> };
type CoachingPayload = { coach?: { name?: string }; weeks?: number; sharedCreditPct?: number };
type AttributionPayload = { order?: { id?: string } };

/** What a person must change by hand once an assumption-watch proposal is approved: the register entry, and any world.json key that states the same fact. */
export function watchHandUpdate(payload: unknown): string | null {
  const id = ((payload ?? {}) as { entry?: { id?: string } }).entry?.id;
  if (!id) return null;
  const keys = research.tasks.assumptionWatch.alsoUpdate[id] ?? [];
  return `To do by hand: update ${id} in config/assumptions.json${keys.length ? ` and ${keys.join(', ')} in config/world.json, then run npm run seed` : ''}.`;
}

/** What approving does beyond recording the decision, in words. Shown before the decision and kept in the audit row. */
export function approvalEffect(p: { agent: string; payload: unknown }): string {
  const payload = (p.payload ?? {}) as Record<string, unknown>;
  switch (p.agent) {
    case 'outreach':
      return `Each draft is logged as an activity for ${(payload as OutreachPayload).advisor?.name ?? 'the advisor'} and to the audit trail. Nothing is sent.`;
    case 'attribution':
      return `Order ${(payload as AttributionPayload).order?.id ?? ''} is credited to the advisor and counts toward their attributed revenue.`;
    case 'allocation':
      return 'Each client\u2019s next best action becomes the call to confirm the allocation. No stock moves until the advisor confirms with the client.';
    case 'stock_buyback':
      return `The door\u2019s buyback units go up by ${(payload as BuybackPayload).unitsLeftAtExit ?? 0}.`;
    case 'coaching':
      return 'The pairing starts today: it is added to the person\u2019s activity and their coaching plan runs from this date.';
    case 'service_coverage':
      return 'The decision is recorded on the door. Its status changes to service partner when the door exits.';
    case 'assumption_watch':
      return `The register update is accepted and recorded in the audit trail. Nothing edits the register. ${watchHandUpdate(payload) ?? 'A person changes config/assumptions.json.'}`;
    case 'wave_gate':
      return 'The decision is recorded against the wave gate. Exit dates are part of the scenario and are not changed here.';
    default:
      return 'The decision is recorded. Nothing else changes.';
  }
}

/** Why the persona in force may not decide this proposal; null when they may. */
export function decisionBlock(persona: Persona, p: { agent: string; regionId: string | null }): string | null {
  if (p.agent === TALENT_REVIEW) return 'A role-fit review is decided on the Organization page, where a leader records an outcome.';
  if (persona.staffName) return `${persona.name} is acting as an advisor. Proposals are decided by a regional lead or the national team.`;
  if (persona.regionId && p.regionId && p.regionId !== persona.regionId) return `${persona.name} decides proposals for their own region.`;
  return null;
}

/** One reversible change made by a decision, kept in the audit row so a demo reset can undo it. */
export type Effect =
  | { kind: 'set'; model: 'Door' | 'Order' | 'Client' | 'WeeklyStaffMetric'; id: string; field: string; before: string | number; after: string | number }
  | { kind: 'created'; model: 'Activity'; id: string };

export type DecisionInput = {
  proposalId: string;
  decision: 'approve' | 'reject';
  reason?: string;
  note?: string;
  /** Outreach only: the drafts as edited by the person approving. */
  drafts?: Array<{ clientId: string; message: string }>;
  decidedBy: string;
  actor: string;
  persona: Persona;
};
export type DecisionResult = { ok: true; logged: number } | { ok: false; error: string };

export async function decideProposal(d: DecisionInput): Promise<DecisionResult> {
  if (d.decision === 'reject' && !portal.rejectReasons.includes(d.reason ?? '')) return { ok: false, error: 'Choose a reason.' };
  return db.$transaction(async (tx): Promise<DecisionResult> => {
    const p = await tx.agentProposal.findUnique({ where: { id: d.proposalId } });
    if (!p) return { ok: false, error: 'This proposal no longer exists.' };
    const block = decisionBlock(d.persona, p);
    if (block) return { ok: false, error: block };
    const status = d.decision === 'approve' ? 'approved' : 'rejected';
    const at = asOf();
    const changed = await tx.agentProposal.updateMany({
      where: { id: p.id, status: 'pending' },
      data: { status, reason: d.decision === 'reject' ? d.reason : null, note: d.note || null, decidedBy: d.decidedBy, decidedAt: at },
    });
    if (changed.count !== 1) return { ok: false, error: 'This proposal has already been decided.' };

    const effects: Effect[] = [];
    // A decision that covers several items is one audit line: this event is the parent, and each
    // item is a child event carrying the same batchId (written after the parent, below).
    const batchId = newBatchId();
    const items: Prisma.AuditEventCreateManyInput[] = [];
    const door = p.doorId ? await tx.door.findUnique({ where: { id: p.doorId }, select: { name: true, city: true } }) : null;
    const scope = door ? `${door.name}, ${door.city}` : null;
    let logged = 0;
    let edited = 0;
    if (d.decision === 'approve') {
      const set = (model: Extract<Effect, { kind: 'set' }>['model'], id: string, field: string, before: string | number, after: string | number) =>
        effects.push({ kind: 'set', model, id, field, before, after });

      if (p.agent === 'outreach') {
        const payload = (p.payload ?? {}) as OutreachPayload;
        const advisorId = p.staffId ?? payload.advisor?.id;
        const owners = payload.owners ?? [];
        const text = new Map((d.drafts ?? []).map((x) => [x.clientId, x.message.trim()]));
        // Only owners still in this advisor's book and not opted out of contact.
        const clients = advisorId
          ? await tx.client.findMany({ where: { id: { in: owners.map((o) => o.clientId) }, advisorId, consent: { not: 'opted_out' } }, select: { id: true, firstName: true, lastName: true, channelPref: true } })
          : [];
        const byId = new Map(clients.map((c) => [c.id, c]));
        const rows = owners.flatMap((o) => {
          const c = byId.get(o.clientId);
          const message = text.get(o.clientId) || o.draft || '';
          if (!c || !message) return [];
          return [{ id: `${LOGGED_DRAFT_PREFIX}${randomUUID()}`, c, message, edited: message !== (o.draft ?? ''), channel: draftChannel(c.channelPref) }];
        });
        if (rows.length && advisorId) {
          await tx.activity.createMany({
            data: rows.map((r) => ({ id: r.id, at, staffId: advisorId, clientId: r.c.id, type: r.channel, outcome: 'logged', note: `Outreach draft approved and logged, not sent: ${r.message}` })),
          });
          items.push(
            ...rows.map((r) => ({
              batchId,
              actor: d.actor,
              action: 'outreach_draft_logged',
              entity: 'Activity',
              entityId: r.id,
              detail: {
                agent: 'outreach',
                proposalId: p.id,
                clientId: r.c.id,
                clientName: `${r.c.firstName} ${r.c.lastName}`,
                advisorId,
                advisorName: payload.advisor?.name ?? null,
                channel: r.channel,
                edited: r.edited,
                message: r.message,
                sent: false,
                persona: d.persona.id,
              },
            })),
          );
          for (const r of rows) effects.push({ kind: 'created', model: 'Activity', id: r.id });
        }
        logged = rows.length;
        edited = rows.filter((r) => r.edited).length;
      } else if (p.agent === 'attribution') {
        const orderId = ((p.payload ?? {}) as AttributionPayload).order?.id;
        const order = orderId ? await tx.order.findUnique({ where: { id: orderId } }) : null;
        if (order && p.staffId && order.attribution === 'disputed') {
          await tx.order.update({ where: { id: order.id }, data: { attribution: 'consult_30d', advisorId: p.staffId } });
          set('Order', order.id, 'attribution', order.attribution, 'consult_30d');
          if (order.advisorId !== p.staffId) set('Order', order.id, 'advisorId', order.advisorId ?? '', p.staffId);
          // The weekly figures the team table and the talent scores read.
          const week = await tx.weeklyStaffMetric.findFirst({ where: { staffId: p.staffId, weekStart: weekStart(order.placedAt) } });
          if (week) {
            await tx.weeklyStaffMetric.update({ where: { id: week.id }, data: { attributedUsd: week.attributedUsd + order.netUsd, conversions: week.conversions + 1 } });
            set('WeeklyStaffMetric', week.id, 'attributedUsd', week.attributedUsd, week.attributedUsd + order.netUsd);
            set('WeeklyStaffMetric', week.id, 'conversions', week.conversions, week.conversions + 1);
          }
        }
      } else if (p.agent === 'stock_buyback') {
        const units = ((p.payload ?? {}) as BuybackPayload).unitsLeftAtExit ?? 0;
        const door = p.doorId ? await tx.door.findUnique({ where: { id: p.doorId } }) : null;
        if (door && units > 0) {
          await tx.door.update({ where: { id: door.id }, data: { buybackUnits: door.buybackUnits + units } });
          set('Door', door.id, 'buybackUnits', door.buybackUnits, door.buybackUnits + units);
        }
      } else if (p.agent === 'allocation') {
        const payload = (p.payload ?? {}) as AllocationPayload;
        const clients = await tx.client.findMany({ where: { id: { in: (payload.clients ?? []).map((c) => c.clientId) } }, select: { id: true, firstName: true, lastName: true, nextBestAction: true } });
        const next = `Allocation approved for the ${payload.product?.name ?? 'waitlisted watch'}: call to confirm and arrange delivery`;
        for (const c of clients) {
          await tx.client.update({ where: { id: c.id }, data: { nextBestAction: next } });
          set('Client', c.id, 'nextBestAction', c.nextBestAction, next);
          items.push({
            batchId,
            actor: d.actor,
            action: 'allocation_client_updated',
            entity: 'Client',
            entityId: c.id,
            detail: { agent: 'allocation', proposalId: p.id, clientId: c.id, clientName: `${c.firstName} ${c.lastName}`, summary: 'Next best action set', persona: d.persona.id },
          });
        }
      } else if (p.agent === 'coaching' && p.staffId) {
        const payload = (p.payload ?? {}) as CoachingPayload;
        const id = `${DECISION_ACTIVITY_PREFIX}${randomUUID()}`;
        await tx.activity.create({
          data: {
            id,
            at,
            staffId: p.staffId,
            type: 'coaching',
            outcome: 'logged',
            note: `Coaching pairing with ${payload.coach?.name ?? 'a colleague'} approved by ${d.decidedBy}: ${payload.weeks ?? ''} weeks, ${payload.sharedCreditPct ?? ''}% shared credit`,
          },
        });
        effects.push({ kind: 'created', model: 'Activity', id });
      }
    }

    if (d.decision === 'reject' && p.agent === 'outreach') {
      // The drafts this rejection turns down, one child event per owner. Nothing else changes.
      const payload = (p.payload ?? {}) as OutreachPayload;
      items.push(
        ...(payload.owners ?? []).map((o) => ({
          batchId,
          actor: d.actor,
          action: 'outreach_draft_rejected',
          entity: 'Client',
          entityId: o.clientId,
          detail: { agent: 'outreach', proposalId: p.id, clientId: o.clientId, clientName: o.name, advisorName: payload.advisor?.name ?? null, reason: d.reason ?? null, sent: false, persona: d.persona.id },
        })),
      );
    }

    await tx.auditEvent.create({
      data: {
        ...(items.length ? { id: batchId, batchId } : {}),
        actor: d.actor,
        action: d.decision === 'approve' ? 'proposal_approved' : 'proposal_rejected',
        entity: 'AgentProposal',
        entityId: p.id,
        detail: {
          agent: p.agent,
          title: p.title,
          regionId: p.regionId,
          scope,
          items: items.length,
          reason: d.decision === 'reject' ? (d.reason ?? null) : null,
          note: d.note || null,
          decidedBy: d.decidedBy,
          persona: d.persona.id,
          ...(d.decision === 'approve' ? { effect: approvalEffect(p), draftsLogged: logged, draftsEdited: edited } : {}),
          ...(d.decision === 'approve' && p.agent === 'assumption_watch' ? { summary: `Register update accepted. ${watchHandUpdate(p.payload) ?? ''}`.trim() } : {}),
          effects: effects as unknown as Prisma.InputJsonValue,
        },
      },
    });
    if (items.length) await tx.auditEvent.createMany({ data: items });
    return { ok: true, logged };
  });
}

/** The line under a decided proposal: who, when, and the reason or outcome. */
export function decidedLine(p: { decidedBy: string | null; decidedAt: Date | null }): string | null {
  return p.decidedBy && p.decidedAt ? `${p.decidedBy}, ${formatDate(p.decidedAt)}` : null;
}

/** The outcome a leader recorded on a talent review, or null. */
export function reviewOutcome(p: { agent: string; payload: unknown }): string | null {
  if (p.agent !== TALENT_REVIEW) return null;
  return ((p.payload ?? {}) as { selectedOutcome?: string | null }).selectedOutcome ?? null;
}
