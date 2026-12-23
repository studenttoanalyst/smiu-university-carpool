import { randomUUID } from "node:crypto";
import { desc } from "drizzle-orm";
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

export type AuditEntryRecord = AuditWriteResult;

export interface AuditQueryOptions {
  limit?: number;
}

/**
 * Platform-owned audit log port. Every admin read/action writes through this
 * so the entry stays in the same transaction as the audited work (ADR-09).
 */
export interface AuditLog<Tx = unknown> {
  append(tx: Tx, input: AuditEntryInput): Promise<AuditWriteResult>;
  list(tx: Tx, options?: AuditQueryOptions): Promise<AuditEntryRecord[]>;
}

/** Minimal shape accepted by Drizzle's query builder. */
export interface AuditReader {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  select: (...args: any[]) => any;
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

/** Read audit entries newest first. */
export async function listAuditEntries(
  db: AuditReader,
  options: AuditQueryOptions = {},
): Promise<AuditEntryRecord[]> {
  const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
  const rows = (await db
    .select()
    .from(auditEntry)
    .orderBy(desc(auditEntry.createdAt))
    .limit(limit)) as AuditEntryRecord[];
  return rows.map((row) => ({
    id: row.id,
    actorId: row.actorId ?? null,
    action: row.action,
    targetType: row.targetType ?? null,
    targetId: row.targetId ?? null,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt,
  }));
}

/** In-memory audit log for tests and the local demo wiring. */
export function createInMemoryAuditLog(): AuditLog<unknown> & {
  entries: AuditEntryRecord[];
} {
  const entries: AuditEntryRecord[] = [];
  return {
    entries,
    async append(_tx, input) {
      const created: AuditEntryRecord = {
        id: randomUUID(),
        actorId: input.actorId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata ?? null,
        createdAt: systemClock.now(),
      };
      entries.push(created);
      return { ...created };
    },
    async list(_tx, options = {}) {
      const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
      return [...entries]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit)
        .map((entry) => ({ ...entry }));
    },
  };
}

/** Drizzle-backed audit log combining append and list inside the active transaction. */
export function createDrizzleAuditLog<Tx = unknown>(
  db: AuditInserter & AuditReader,
  clock: Clock = systemClock,
): AuditLog<Tx> {
  return {
    append: (tx, input) =>
      appendAudit((tx as unknown as AuditInserter | undefined) ?? db, input, clock),
    list: (tx, options) =>
      listAuditEntries((tx as unknown as AuditReader | undefined) ?? db, options),
  };
}
