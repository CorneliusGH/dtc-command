-- A bulk action reads as one line in the audit trail: a parent event and its child events share a batchId.
ALTER TABLE "AuditEvent" ADD COLUMN "batchId" TEXT;

CREATE INDEX "AuditEvent_batchId_idx" ON "AuditEvent"("batchId");

ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AuditEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
