import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { moderationAction, report, reportEvidence } from "./schema";
import type {
  ModerationActionRecord,
  ReportEvidenceRecord,
  ReportRecord,
  SafetyAdminRepository,
} from "./repository";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleSafetyAdminRepository<Tx = unknown>(
  db: DrizzleRunner,
): SafetyAdminRepository<Tx> {
  return {
    async insertReport(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(report)
        .values({
          reporterId: input.reporterId,
          targetUserId: input.targetUserId,
          tripId: input.tripId ?? null,
          conversationId: input.conversationId ?? null,
          reason: input.reason,
          details: input.details ?? null,
          status: input.status ?? "open",
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
        })
        .returning();
      return { ...rows[0]! } as ReportRecord;
    },

    async findReportById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(report)
        .where(eq(report.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as ReportRecord) : null;
    },

    async listReports(tx, status) {
      const runner = asRunner(db, tx);
      const rows = status
        ? await runner
            .select()
            .from(report)
            .where(eq(report.status, status))
            .orderBy(desc(report.createdAt))
        : await runner.select().from(report).orderBy(desc(report.createdAt));
      return rows.map((row) => ({ ...row }) as ReportRecord);
    },

    async updateReportStatus(tx, id, status, patch) {
      const rows = await asRunner(db, tx)
        .update(report)
        .set({
          status,
          ...(patch?.closedAt !== undefined ? { closedAt: patch.closedAt } : {}),
          ...(patch?.updatedAt !== undefined
            ? { updatedAt: patch.updatedAt }
            : {}),
        })
        .where(eq(report.id, id))
        .returning();
      return rows[0] ? ({ ...rows[0] } as ReportRecord) : null;
    },

    async insertReportEvidence(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(reportEvidence)
        .values({
          reportId: input.reportId,
          kind: input.kind,
          snapshot: input.snapshot ?? null,
          filePath: input.filePath ?? null,
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! } as ReportEvidenceRecord;
    },

    async listReportEvidence(tx, reportId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(reportEvidence)
        .where(eq(reportEvidence.reportId, reportId))
        .orderBy(asc(reportEvidence.createdAt));
      return rows.map((row) => ({ ...row }) as ReportEvidenceRecord);
    },

    async purgeClosedReportEvidenceBefore(tx, closedBefore) {
      const runner = asRunner(db, tx);
      const closedReports = await runner
        .select({ id: report.id })
        .from(report)
        .where(
          and(
            eq(report.status, "closed"),
            lte(report.closedAt, closedBefore),
          ),
        );
      if (closedReports.length === 0) return 0;
      const reportIds = closedReports.map((r) => r.id);
      const deleted = await runner
        .delete(reportEvidence)
        .where(inArray(reportEvidence.reportId, reportIds))
        .returning({ id: reportEvidence.id });
      return deleted.length;
    },

    async insertModerationAction(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(moderationAction)
        .values({
          actorId: input.actorId,
          targetUserId: input.targetUserId,
          reportId: input.reportId ?? null,
          action: input.action,
          reason: input.reason ?? null,
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! } as ModerationActionRecord;
    },

    async listModerationActions(tx, targetUserId) {
      const runner = asRunner(db, tx);
      const rows = targetUserId
        ? await runner
            .select()
            .from(moderationAction)
            .where(eq(moderationAction.targetUserId, targetUserId))
            .orderBy(desc(moderationAction.createdAt))
        : await runner
            .select()
            .from(moderationAction)
            .orderBy(desc(moderationAction.createdAt));
      return rows.map((row) => ({ ...row }) as ModerationActionRecord);
    },
  };
}
