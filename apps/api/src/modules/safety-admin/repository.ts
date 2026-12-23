import { randomUUID } from "node:crypto";

export type ReportStatus = "open" | "reviewing" | "closed";

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetUserId: string;
  tripId: string | null;
  conversationId: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
}

export interface ReportEvidenceRecord {
  id: string;
  reportId: string;
  kind: string;
  snapshot: Record<string, unknown> | null;
  filePath: string | null;
  createdAt: Date;
}

export interface ModerationActionRecord {
  id: string;
  actorId: string;
  targetUserId: string;
  reportId: string | null;
  action: string;
  reason: string | null;
  createdAt: Date;
}

export interface SafetyAdminRepository<Tx = unknown> {
  insertReport(
    tx: Tx,
    input: {
      reporterId: string;
      targetUserId: string;
      tripId?: string | null;
      conversationId?: string | null;
      reason: string;
      details?: string | null;
      status?: ReportStatus;
      createdAt: Date;
      updatedAt: Date;
    },
  ): Promise<ReportRecord>;
  findReportById(tx: Tx, id: string): Promise<ReportRecord | null>;
  listReports(tx: Tx, status?: ReportStatus): Promise<ReportRecord[]>;
  updateReportStatus(
    tx: Tx,
    id: string,
    status: ReportStatus,
    patch?: { closedAt?: Date | null; updatedAt?: Date },
  ): Promise<ReportRecord | null>;

  insertReportEvidence(
    tx: Tx,
    input: {
      reportId: string;
      kind: string;
      snapshot?: Record<string, unknown> | null;
      filePath?: string | null;
      createdAt: Date;
    },
  ): Promise<ReportEvidenceRecord>;
  listReportEvidence(
    tx: Tx,
    reportId: string,
  ): Promise<ReportEvidenceRecord[]>;
  purgeClosedReportEvidenceBefore(tx: Tx, closedBefore: Date): Promise<number>;

  insertModerationAction(
    tx: Tx,
    input: {
      actorId: string;
      targetUserId: string;
      reportId?: string | null;
      action: string;
      reason?: string | null;
      createdAt: Date;
    },
  ): Promise<ModerationActionRecord>;
  listModerationActions(
    tx: Tx,
    targetUserId?: string,
  ): Promise<ModerationActionRecord[]>;
}

export function createInMemorySafetyAdminRepository(): SafetyAdminRepository<unknown> & {
  state: {
    reports: Map<string, ReportRecord>;
    evidence: Map<string, ReportEvidenceRecord>;
    moderationActions: Map<string, ModerationActionRecord>;
  };
} {
  const reports = new Map<string, ReportRecord>();
  const evidence = new Map<string, ReportEvidenceRecord>();
  const moderationActions = new Map<string, ModerationActionRecord>();
  const cloneReport = (row: ReportRecord): ReportRecord => ({ ...row });
  const cloneEvidence = (row: ReportEvidenceRecord): ReportEvidenceRecord => ({
    ...row,
    snapshot: row.snapshot ? { ...row.snapshot } : null,
  });
  const cloneAction = (row: ModerationActionRecord): ModerationActionRecord => ({
    ...row,
  });

  return {
    state: { reports, evidence, moderationActions },

    async insertReport(_tx, input) {
      const row: ReportRecord = {
        id: randomUUID(),
        reporterId: input.reporterId,
        targetUserId: input.targetUserId,
        tripId: input.tripId ?? null,
        conversationId: input.conversationId ?? null,
        reason: input.reason,
        details: input.details ?? null,
        status: input.status ?? "open",
        createdAt: input.createdAt,
        updatedAt: input.updatedAt,
        closedAt: null,
      };
      reports.set(row.id, row);
      return cloneReport(row);
    },
    async findReportById(_tx, id) {
      const row = reports.get(id);
      return row ? cloneReport(row) : null;
    },
    async listReports(_tx, status) {
      return [...reports.values()]
        .filter((row) => (status ? row.status === status : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(cloneReport);
    },
    async updateReportStatus(_tx, id, status, patch) {
      const row = reports.get(id);
      if (!row) return null;
      const updated: ReportRecord = {
        ...row,
        status,
        ...(patch?.closedAt !== undefined ? { closedAt: patch.closedAt } : {}),
        ...(patch?.updatedAt !== undefined ? { updatedAt: patch.updatedAt } : {}),
      };
      reports.set(id, updated);
      return cloneReport(updated);
    },

    async insertReportEvidence(_tx, input) {
      const row: ReportEvidenceRecord = {
        id: randomUUID(),
        reportId: input.reportId,
        kind: input.kind,
        snapshot: input.snapshot ?? null,
        filePath: input.filePath ?? null,
        createdAt: input.createdAt,
      };
      evidence.set(row.id, row);
      return cloneEvidence(row);
    },
    async listReportEvidence(_tx, reportId) {
      return [...evidence.values()]
        .filter((row) => row.reportId === reportId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map(cloneEvidence);
    },
    async purgeClosedReportEvidenceBefore(_tx, closedBefore) {
      const expiredReportIds = new Set<string>();
      for (const report of reports.values()) {
        if (
          report.status === "closed" &&
          report.closedAt !== null &&
          report.closedAt.getTime() <= closedBefore.getTime()
        ) {
          expiredReportIds.add(report.id);
        }
      }
      let purged = 0;
      for (const [id, ev] of evidence.entries()) {
        if (expiredReportIds.has(ev.reportId)) {
          evidence.delete(id);
          purged += 1;
        }
      }
      return purged;
    },

    async insertModerationAction(_tx, input) {
      const row: ModerationActionRecord = {
        id: randomUUID(),
        actorId: input.actorId,
        targetUserId: input.targetUserId,
        reportId: input.reportId ?? null,
        action: input.action,
        reason: input.reason ?? null,
        createdAt: input.createdAt,
      };
      moderationActions.set(row.id, row);
      return cloneAction(row);
    },
    async listModerationActions(_tx, targetUserId) {
      return [...moderationActions.values()]
        .filter((row) => (targetUserId ? row.targetUserId === targetUserId : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(cloneAction);
    },
  };
}
