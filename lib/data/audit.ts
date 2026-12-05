// Every decision, logged draft, persona switch and sign-in writes an AuditEvent.
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';

export type AuditInput = {
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  detail?: Prisma.InputJsonValue;
};

export function writeAudit(event: AuditInput) {
  return db.auditEvent.create({
    data: {
      actor: event.actor,
      action: event.action,
      entity: event.entity,
      entityId: event.entityId,
      detail: event.detail ?? {},
    },
  });
}

export type AuditFilters = {
  /** A persona ID from config/portal.json. */
  persona?: string;
  action?: string;
  /** Inclusive start and exclusive end, as instants. */
  from?: Date;
  to?: Date;
  take?: number;
  skip?: number;
};

function whereOf(f: AuditFilters, personaName?: string): Prisma.AuditEventWhereInput {
  const and: Prisma.AuditEventWhereInput[] = [];
  if (f.action) and.push({ action: f.action });
  if (f.from || f.to) and.push({ at: { gte: f.from, lt: f.to } });
  if (f.persona) {
    // The persona acted as when the event was written; a switch counts for the persona switched to;
    // seeded history names the person, so a persona's own name matches too.
    and.push({
      OR: [
        { detail: { path: ['persona'], equals: f.persona } },
        { action: 'persona_switch', entityId: f.persona },
        ...(personaName ? [{ actor: personaName }] : []),
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

/** The audit trail, newest first. Never capped: `take` and `skip` page through every row. */
export async function listAudit(filters: AuditFilters = {}, personaName?: string) {
  const where = whereOf(filters, personaName);
  const [total, rows, actions, all] = await Promise.all([
    db.auditEvent.count({ where }),
    db.auditEvent.findMany({ where, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: filters.take, skip: filters.skip }),
    db.auditEvent.groupBy({ by: ['action'], _count: true, orderBy: { action: 'asc' } }),
    db.auditEvent.count(),
  ]);
  return { total, all, rows, actions: actions.map((a) => ({ action: a.action, events: a._count })) };
}
export type AuditRow = Awaited<ReturnType<typeof listAudit>>['rows'][number];
