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
