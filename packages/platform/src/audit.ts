import { systemClock, type Clock } from "./clock";
import { auditEntry } from "./db/schema";

export interface AuditEntryInput {
  actorId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditWriteResult {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

/**
 * Minimal structural type satisfied by a Drizzle database or transaction.
 */
export interface AuditInserter {
  insert(table: typeof auditEntry): {
    values(value: typeof auditEntry.$inferInsert): {
      returning(): PromiseLike<Array<{ id: string }>>;
    };
  };
}

/**
 * Append an audit entry. Pass the current transaction to keep it atomic
 * with the audited action.
 */
export async function appendAudit(
  db: AuditInserter,
  input: AuditEntryInput,
  clock: Clock = systemClock,
): Promise<AuditWriteResult> {
  const row: typeof auditEntry.$inferInsert = {
    actorId: input.actorId ?? null,
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    metadata: input.metadata ?? null,
    createdAt: clock.now(),
  };
  const inserted = await db.insert(auditEntry).values(row).returning();
  const id = inserted[0]?.id;
  if (!id) {
    throw new Error("Audit entry insert returned no row");
  }
  return {
    id,
    actorId: row.actorId ?? null,
    action: row.action,
    targetType: row.targetType ?? null,
    targetId: row.targetId ?? null,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt as Date,
  };
}
