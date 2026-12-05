// Demo reset (PRD 11): put back everything decided since the seed and keep the world.
// One function, two callers: `npm run demo:reset` and the admin "Reset demo" item in the user menu.
import { DECISION_ACTIVITY_PREFIX, LOGGED_DRAFT_PREFIX } from '@/lib/data/proposals';
import { db } from '@/lib/db';
import { generateWorld } from '@/lib/synth/generate';

type RecordedEffect = { kind?: string; model?: string; id?: string; field?: string; before?: string | number };
export type ResetSummary = { proposalsRestored: number; changesUndone: number; activitiesRemoved: number; auditEventsRemoved: number; summary: string };

/**
 * Undoes each approval's recorded effects (newest first), removes the activities decisions
 * created, reopens the proposals as generated, clears the audit rows written since seeding,
 * and writes one AuditEvent naming who ran it. The seeded world is not touched.
 */
export async function resetDecisions(actor: string, persona?: string): Promise<ResetSummary> {
  const w = generateWorld();
  return db.$transaction(
    async (tx) => {
      const audits = await tx.auditEvent.findMany({ orderBy: [{ at: 'desc' }, { id: 'desc' }] });
      const since = audits.filter((a) => (a.detail as { seeded?: boolean } | null)?.seeded !== true);
      let undone = 0;
      for (const a of since) {
        const effects = ((a.detail as { effects?: RecordedEffect[] } | null)?.effects ?? []).slice().reverse();
        for (const e of effects) {
          if (e.kind !== 'set' || !e.id || !e.field || e.before === undefined) continue;
          const data = { [e.field]: e.field === 'advisorId' && e.before === '' ? null : e.before };
          if (e.model === 'Door') await tx.door.update({ where: { id: e.id }, data });
          else if (e.model === 'Order') await tx.order.update({ where: { id: e.id }, data });
          else if (e.model === 'Client') await tx.client.update({ where: { id: e.id }, data });
          else if (e.model === 'WeeklyStaffMetric') await tx.weeklyStaffMetric.update({ where: { id: e.id }, data });
          else continue;
          undone += 1;
        }
      }
      const activities = await tx.activity.deleteMany({ where: { OR: [{ id: { startsWith: LOGGED_DRAFT_PREFIX } }, { id: { startsWith: DECISION_ACTIVITY_PREFIX } }] } });
      const current = new Map((await tx.agentProposal.findMany({ select: { id: true, status: true, decidedAt: true } })).map((p) => [p.id, p]));
      let reopened = 0;
      for (const p of w.proposals) {
        const now = current.get(p.id);
        if (!now || (now.status === p.status && (now.decidedAt?.getTime() ?? null) === (p.decidedAt ? new Date(p.decidedAt).getTime() : null))) continue;
        await tx.agentProposal.update({
          where: { id: p.id },
          data: { status: p.status, reason: p.reason ?? null, note: p.note ?? null, decidedBy: p.decidedBy ?? null, decidedAt: p.decidedAt ?? null, payload: p.payload },
        });
        reopened += 1;
      }
      const removed = await tx.auditEvent.deleteMany({ where: { id: { in: since.map((a) => a.id) } } });
      const detail = { ...(persona ? { persona } : {}), proposalsRestored: reopened, changesUndone: undone, activitiesRemoved: activities.count, auditEventsRemoved: removed.count, summary: 'Decisions since the seed were removed' };
      await tx.auditEvent.create({ data: { actor, action: 'demo_reset', entity: 'System', entityId: 'demo', detail } });
      return detail;
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}
