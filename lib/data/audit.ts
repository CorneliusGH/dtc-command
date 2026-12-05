// Every decision, logged draft, persona switch and sign-in writes an AuditEvent.
import { randomUUID } from 'node:crypto';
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

/** A new batch ID. The parent event of a bulk action takes it as its own id; its children carry it. */
export const newBatchId = () => `AB-${randomUUID()}`;

/**
 * The audit trail, newest first, one line per action. A bulk action is one line: its parent
 * event, with every child event nested under it. A line matches the filters when the parent or
 * any of its children does. Never capped: `take` and `skip` page through every line, and a
 * line always carries all of its children.
 */
export async function listAudit(filters: AuditFilters = {}, personaName?: string) {
  const match = whereOf(filters, personaName);
  // A line is an event outside any batch, or a batch's parent (the event whose id is the batch ID).
  const line: Prisma.AuditEventWhereInput = { OR: [{ batchId: null }, { id: { equals: db.auditEvent.fields.batchId } }] };
  const filtered = Object.keys(match).length > 0;
  const where: Prisma.AuditEventWhereInput = filtered ? { AND: [line, { OR: [match, { items: { some: match } }] }] } : line;
  const order = [{ at: 'desc' as const }, { id: 'desc' as const }];
  const [total, lines, actions, all, allLines] = await Promise.all([
    db.auditEvent.count({ where }),
    db.auditEvent.findMany({ where, orderBy: order, take: filters.take, skip: filters.skip }),
    db.auditEvent.groupBy({ by: ['action'], _count: true, orderBy: { action: 'asc' } }),
    db.auditEvent.count(),
    db.auditEvent.count({ where: line }),
  ]);
  const batchIds = lines.flatMap((r) => (r.batchId ? [r.batchId] : []));
  const children = batchIds.length
    ? await db.auditEvent.findMany({ where: { batchId: { in: batchIds }, NOT: { id: { in: batchIds } } }, orderBy: [{ at: 'asc' }, { id: 'asc' }] })
    : [];
  const matching = batchIds.length && filtered
    ? new Set((await db.auditEvent.findMany({ where: { AND: [match, { batchId: { in: batchIds } }] }, select: { id: true } })).map((r) => r.id))
    : null;
  const rows = lines.map((r) => ({
    ...r,
    children: r.batchId ? children.filter((c) => c.batchId === r.batchId).map((c) => ({ ...c, matches: matching ? matching.has(c.id) : true })) : [],
    /** With filters on: whether the parent itself matches, or only some of its children. */
    matches: matching && r.batchId ? matching.has(r.id) : true,
  }));
  return { total, all, allLines, rows, actions: actions.map((a) => ({ action: a.action, events: a._count })) };
}
export type AuditLine = Awaited<ReturnType<typeof listAudit>>['rows'][number];
export type AuditRow = Omit<AuditLine, 'children' | 'matches'>;
