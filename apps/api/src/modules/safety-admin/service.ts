import {
  AdminPlaceCreateBodySchema,
  AdminPlaceSuggestionDecisionBodySchema,
  AdminPlaceUpdateBodySchema,
  AdminReportDecisionBodySchema,
  AdminSettingsSchema,
  AdminSettingsUpdateBodySchema,
  AdminTripTakedownBodySchema,
  ModerationBodySchema,
  ReportBodySchema,
  VerificationDecisionBodySchema,
  type AdminPlaceCreateBody,
  type AdminPlaceSuggestionDecisionBody,
  type AdminPlaceUpdateBody,
  type AdminReport,
  type AdminReportDecisionBody,
  type AdminReportEvidence,
  type AdminSettings,
  type AdminSettingsUpdateBody,
  type AdminTripTakedownBody,
  type AdminVerificationItem,
  type AdminWeeklyStats,
  type AuditEntry,
  type ModerationBody,
  type Place,
  type PlaceSuggestion,
  type ReportBody,
  type VerificationDecisionBody,
  type VerificationRequest,
} from "@smiu/contract";
import {
  badRequest,
  createInMemorySettingStore,
  notFound,
  runUnitOfWork,
  systemClock,
  type AuditEntryRecord,
  type AuditLog,
  type AuditQueryOptions,
  type Clock,
  type DomainEvent,
  type EventBus,
  type SettingStore,
  type TransactionManager,
} from "@smiu/platform";
import type {
  FileStore,
} from "../identity-access";
import type {
  UserProfileView,
  VerificationRequestRecord,
} from "../identity-access";
import type {
  ModerationActionRecord,
  ReportRecord,
  SafetyAdminRepository,
} from "./repository";

export type ModerationActionType = "suspend" | "ban" | "reinstate";

export const REPORT_EVIDENCE_PURGE_AGE_MS = 90 * 24 * 60 * 60 * 1000;
export const ADMIN_SETTINGS_KEY = "admin.system_settings";
export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  maxActiveTripsPerUser: 5,
  maxPendingRequestsPerUser: 5,
  searchPrimaryRadiusKm: 1.5,
  searchFallbackRadiusKm: 3,
};

export interface SafetyAdminIdentityPort<Tx> {
  getUserProfileInTx(tx: Tx, userId: string): Promise<UserProfileView | null>;
  countUsersInTx?(
    tx: Tx,
  ): Promise<{ totalUsers: number; verifiedUsers: number }>;
  listPendingVerificationRequestsInTx(
    tx: Tx,
  ): Promise<
    Array<{ verification: VerificationRequestRecord; fullName: string }>
  >;
  getVerificationRequestByIdInTx(
    tx: Tx,
    id: string,
  ): Promise<VerificationRequestRecord | null>;
  decideVerificationInTx(
    tx: Tx,
    input: {
      verificationId: string;
      decision: "approved" | "rejected";
      reason?: string;
      adminId: string;
      now?: Date;
    },
  ): Promise<VerificationRequestRecord>;
  moderateAccountInTx(
    tx: Tx,
    targetUserId: string,
    action: ModerationActionType,
    reason?: string,
  ): Promise<{ profile: UserProfileView; event: DomainEvent }>;
}

export interface SafetyAdminChatPort<Tx> {
  evidenceSnapshot(
    tx: Tx,
    conversationId: string,
  ): Promise<Record<string, unknown> | null>;
}

export interface SafetyAdminTripsPort<Tx> {
  takedownTripInTx(tx: Tx, tripId: string): Promise<{ id: string }>;
  countStatsInTx?(
    tx: Tx,
    since: Date,
  ): Promise<{ activeTrips: number; tripsCreatedSince: number }>;
}

export interface SafetyAdminSeatRequestsPort<Tx> {
  countStatsInTx?(
    tx: Tx,
    since: Date,
  ): Promise<{ pendingSeatRequests: number; acceptedSeatRequestsSince: number }>;
}

export interface SafetyAdminPlacesPort {
  listAllPlaces(): Place[];
  createPlace(input: AdminPlaceCreateBody): Promise<Place>;
  updatePlace(id: string, input: AdminPlaceUpdateBody): Promise<Place>;
  deletePlace(id: string): Promise<void>;
  listSuggestions(status?: "pending" | "approved" | "rejected"): Promise<PlaceSuggestion[]>;
  decideSuggestion(
    id: string,
    input: AdminPlaceSuggestionDecisionBody,
  ): Promise<{ suggestion: PlaceSuggestion; place?: Place }>;
}

export interface SafetyAdminServiceDeps<Tx> {
  repo: SafetyAdminRepository<Tx>;
  identity: SafetyAdminIdentityPort<Tx>;
  chat?: SafetyAdminChatPort<Tx>;
  trips?: SafetyAdminTripsPort<Tx>;
  seatRequests?: SafetyAdminSeatRequestsPort<Tx>;
  places?: SafetyAdminPlacesPort;
  settings?: SettingStore<Tx>;
  fileStore: FileStore;
  audit: AuditLog<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export interface CardImageView {
  bytes: Buffer;
  contentType: string;
}

export interface ModerationResult {
  action: ModerationActionType;
  user: UserProfileView;
  moderationActionId: string;
}

function toAdminReport(record: ReportRecord): AdminReport {
  const report: AdminReport = {
    id: record.id,
    reporterId: record.reporterId,
    targetUserId: record.targetUserId,
    reason: record.reason,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
  };
  if (record.tripId !== null) report.tripId = record.tripId;
  if (record.conversationId !== null) report.conversationId = record.conversationId;
  if (record.details !== null) report.details = record.details;
  return report;
}

function mapVerificationStatus(
  status: VerificationRequestRecord["status"],
): "pending" | "approved" | "rejected" {
  if (status === "approved") return "approved";
  if (status === "rejected" || status === "revoked") return "rejected";
  return "pending";
}

function toVerificationRequest(
  record: VerificationRequestRecord,
): VerificationRequest {
  const result: VerificationRequest = {
    id: record.id,
    userId: record.userId,
    status: mapVerificationStatus(record.status),
    createdAt: record.createdAt.toISOString(),
  };
  if (record.reason !== null) result.reason = record.reason;
  if (record.decidedAt !== null) result.decidedAt = record.decidedAt.toISOString();
  return result;
}

function toAdminVerificationItem(entry: {
  verification: VerificationRequestRecord;
  fullName: string;
}): AdminVerificationItem {
  const item: AdminVerificationItem = {
    id: entry.verification.id,
    userId: entry.verification.userId,
    status: mapVerificationStatus(entry.verification.status),
    createdAt: entry.verification.createdAt.toISOString(),
  };
  if (entry.fullName.length > 0) item.fullName = entry.fullName;
  return item;
}

function toAuditEntry(record: AuditEntryRecord): AuditEntry {
  const entry: AuditEntry = {
    id: record.id,
    action: record.action,
    createdAt: record.createdAt.toISOString(),
  };
  if (record.actorId !== null) entry.actorId = record.actorId;
  if (record.targetType !== null) entry.targetType = record.targetType;
  if (record.targetId !== null) entry.targetId = record.targetId;
  if (record.metadata !== null) entry.metadata = record.metadata;
  return entry;
}

export class SafetyAdminService<Tx = unknown> {
  private readonly deps: SafetyAdminServiceDeps<Tx>;
  private readonly repo: SafetyAdminRepository<Tx>;
  private readonly identity: SafetyAdminIdentityPort<Tx>;
  private readonly fileStore: FileStore;
  private readonly audit: AuditLog<Tx>;
  private readonly settings: SettingStore<Tx>;
  private readonly clock: Clock;

  constructor(deps: SafetyAdminServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.identity = deps.identity;
    this.fileStore = deps.fileStore;
    this.audit = deps.audit;
    this.settings = deps.settings ?? (createInMemorySettingStore() as SettingStore<Tx>);
    this.clock = deps.clock ?? systemClock;
  }

  async fileReport(reporterId: string, input: ReportBody): Promise<AdminReport> {
    const parsed = ReportBodySchema.parse(input);
    if (parsed.targetUserId === reporterId) {
      throw badRequest("You cannot report yourself.");
    }
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const target = await this.identity.getUserProfileInTx(
        tx,
        parsed.targetUserId,
      );
      if (!target) throw notFound("User not found.");
      const now = this.clock.now();
      const report = await this.repo.insertReport(tx, {
        reporterId,
        targetUserId: parsed.targetUserId,
        tripId: parsed.tripId ?? null,
        conversationId: parsed.conversationId ?? null,
        reason: parsed.reason,
        details: parsed.details ?? null,
        status: "open",
        createdAt: now,
        updatedAt: now,
      });
      if (parsed.conversationId && this.deps.chat) {
        const snapshot = await this.deps.chat.evidenceSnapshot(
          tx,
          parsed.conversationId,
        );
        if (snapshot) {
          await this.repo.insertReportEvidence(tx, {
            reportId: report.id,
            kind: "conversation",
            snapshot,
            createdAt: now,
          });
        }
      }
      return toAdminReport(report);
    });
  }

  async listReports(adminId: string): Promise<AdminReport[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const reports = await this.repo.listReports(tx);
      await this.audit.append(tx, {
        actorId: adminId,
        action: "report.list",
        targetType: "report",
      });
      return reports.map(toAdminReport);
    });
  }

  async listPendingVerifications(
    adminId: string,
  ): Promise<AdminVerificationItem[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const pending = await this.identity.listPendingVerificationRequestsInTx(tx);
      await this.audit.append(tx, {
        actorId: adminId,
        action: "verification.list",
        targetType: "verification",
      });
      return pending.map(toAdminVerificationItem);
    });
  }

  /** Append an audit entry before returning card bytes (ADR-11). */
  async viewCard(adminId: string, verificationId: string): Promise<CardImageView> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const verification = await this.identity.getVerificationRequestByIdInTx(
        tx,
        verificationId,
      );
      if (!verification) throw notFound("Verification request not found.");
      if (!verification.cardFilePath) throw notFound("Card image not found.");
      await this.audit.append(tx, {
        actorId: adminId,
        action: "verification.card.view",
        targetType: "verification",
        targetId: verificationId,
      });
      const file = await this.fileStore.read(verification.cardFilePath);
      if (!file) throw notFound("Card image not found.");
      return { bytes: file.bytes, contentType: file.contentType };
    });
  }

  async decideVerification(
    adminId: string,
    verificationId: string,
    input: VerificationDecisionBody,
  ): Promise<VerificationRequest> {
    const parsed = VerificationDecisionBodySchema.parse(input);
    let cardFilePath: string | null = null;
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const verification = await this.identity.getVerificationRequestByIdInTx(
        tx,
        verificationId,
      );
      if (!verification) throw notFound("Verification request not found.");
      cardFilePath = verification.cardFilePath;
      const decided = await this.identity.decideVerificationInTx(tx, {
        verificationId,
        decision: parsed.decision,
        ...(parsed.reason !== undefined ? { reason: parsed.reason } : {}),
        adminId,
        now: this.clock.now(),
      });
      await this.audit.append(tx, {
        actorId: adminId,
        action:
          parsed.decision === "approved"
            ? "verification.approve"
            : "verification.reject",
        targetType: "verification",
        targetId: verificationId,
        ...(parsed.reason !== undefined
          ? { metadata: { reason: parsed.reason } }
          : {}),
      });
      return decided;
    });
    // Delete the card image immediately after the decision commits.
    if (cardFilePath) {
      await this.fileStore.delete(cardFilePath);
    }
    return toVerificationRequest(record);
  }

  async moderate(
    adminId: string,
    targetUserId: string,
    input: ModerationBody,
  ): Promise<ModerationResult> {
    const parsed = ModerationBodySchema.parse(input);
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const { profile, event } = await this.identity.moderateAccountInTx(
        tx,
        targetUserId,
        parsed.action,
        parsed.reason,
      );
      const action = await this.repo.insertModerationAction(tx, {
        actorId: adminId,
        targetUserId,
        reportId: null,
        action: parsed.action,
        reason: parsed.reason ?? null,
        createdAt: this.clock.now(),
      });
      await this.audit.append(tx, {
        actorId: adminId,
        action: `user.${parsed.action}`,
        targetType: "user",
        targetId: targetUserId,
        metadata: {
          moderationActionId: action.id,
          ...(parsed.reason !== undefined ? { reason: parsed.reason } : {}),
        },
      });
      // In-transaction cascade (Trips, Seat Requests, Chat, Notifications).
      uow.publish(event);
      return {
        action: parsed.action,
        user: profile,
        moderationActionId: action.id,
      };
    });
  }

  async listAuditLog(
    _adminId: string,
    options?: AuditQueryOptions,
  ): Promise<AuditEntry[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const entries = await this.audit.list(uow.tx, options);
      return entries.map(toAuditEntry);
    });
  }

  async listModerationActions(
    targetUserId?: string,
  ): Promise<ModerationActionRecord[]> {
    return runUnitOfWork(this.deps, (uow) =>
      this.repo.listModerationActions(uow.tx, targetUserId),
    );
  }

  async listReportEvidence(
    adminId: string,
    reportId: string,
  ): Promise<AdminReportEvidence[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const report = await this.repo.findReportById(tx, reportId);
      if (!report) throw notFound("Report not found.");
      const evidence = await this.repo.listReportEvidence(tx, reportId);
      await this.audit.append(tx, {
        actorId: adminId,
        action: "report.evidence.view",
        targetType: "report",
        targetId: reportId,
      });
      return evidence.map((ev) => ({
        id: ev.id,
        reportId: ev.reportId,
        kind: ev.kind,
        snapshot: ev.snapshot,
        createdAt: ev.createdAt.toISOString(),
      }));
    });
  }

  async decideReport(
    adminId: string,
    reportId: string,
    input: AdminReportDecisionBody,
  ): Promise<AdminReport> {
    const parsed = AdminReportDecisionBodySchema.parse(input);
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const now = this.clock.now();
      const updated = await this.repo.updateReportStatus(
        tx,
        reportId,
        parsed.status,
        {
          updatedAt: now,
          ...(parsed.status === "closed" ? { closedAt: now } : {}),
        },
      );
      if (!updated) throw notFound("Report not found.");
      await this.audit.append(tx, {
        actorId: adminId,
        action: `report.${parsed.status}`,
        targetType: "report",
        targetId: reportId,
      });
      return toAdminReport(updated);
    });
  }

  async takedownTrip(
    adminId: string,
    tripId: string,
    input: AdminTripTakedownBody = {},
  ): Promise<{ id: string; status: "removed" }> {
    const parsed = AdminTripTakedownBodySchema.parse(input);
    if (!this.deps.trips) throw badRequest("Trips service not configured.");
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const removed = await this.deps.trips!.takedownTripInTx(tx, tripId);
      uow.publish({ type: "TripRemoved", payload: { tripId: removed.id } });
      await this.audit.append(tx, {
        actorId: adminId,
        action: "trip.takedown",
        targetType: "trip",
        targetId: removed.id,
        ...(parsed.reason ? { metadata: { reason: parsed.reason } } : {}),
      });
      return { id: removed.id, status: "removed" };
    });
  }

  async getSettings(adminId: string): Promise<AdminSettings> {
    return runUnitOfWork(this.deps, async (uow) => {
      const stored = await this.settings.read<Partial<AdminSettings>>(
        uow.tx,
        ADMIN_SETTINGS_KEY,
      );
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "settings.read",
        targetType: "setting",
      });
      return AdminSettingsSchema.parse({
        ...DEFAULT_ADMIN_SETTINGS,
        ...(stored ?? {}),
      });
    });
  }

  async updateSettings(
    adminId: string,
    input: AdminSettingsUpdateBody,
  ): Promise<AdminSettings> {
    const parsed = AdminSettingsUpdateBodySchema.parse(input);
    return runUnitOfWork(this.deps, async (uow) => {
      const current = await this.settings.read<Partial<AdminSettings>>(
        uow.tx,
        ADMIN_SETTINGS_KEY,
      );
      const next = AdminSettingsSchema.parse({
        ...DEFAULT_ADMIN_SETTINGS,
        ...(current ?? {}),
        ...parsed,
      });
      await this.settings.write(uow.tx, ADMIN_SETTINGS_KEY, next);
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "settings.update",
        targetType: "setting",
        metadata: next,
      });
      return next;
    });
  }

  async getWeeklyStats(adminId: string): Promise<AdminWeeklyStats> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const now = this.clock.now();
      const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const [
        userCounts,
        tripStats,
        seatStats,
        pendingVerifications,
        openReports,
        pendingSuggestions,
      ] = await Promise.all([
        this.identity.countUsersInTx?.(tx) ?? { totalUsers: 0, verifiedUsers: 0 },
        this.deps.trips?.countStatsInTx?.(tx, since) ?? {
          activeTrips: 0,
          tripsCreatedSince: 0,
        },
        this.deps.seatRequests?.countStatsInTx?.(tx, since) ?? {
          pendingSeatRequests: 0,
          acceptedSeatRequestsSince: 0,
        },
        this.identity.listPendingVerificationRequestsInTx(tx),
        this.repo.listReports(tx, "open"),
        this.deps.places?.listSuggestions("pending") ?? [],
      ]);

      await this.audit.append(tx, {
        actorId: adminId,
        action: "stats.weekly.view",
        targetType: "stats",
      });

      return {
        windowDays: 7,
        totalUsers: userCounts.totalUsers,
        verifiedUsers: userCounts.verifiedUsers,
        activeTrips: tripStats.activeTrips,
        tripsCreatedThisWeek: tripStats.tripsCreatedSince,
        pendingSeatRequests: seatStats.pendingSeatRequests,
        acceptedSeatRequestsThisWeek: seatStats.acceptedSeatRequestsSince,
        pendingVerifications: pendingVerifications.length,
        openReports: openReports.length,
        pendingPlaceSuggestions: pendingSuggestions.length,
      };
    });
  }

  async listPlacesAdmin(adminId: string): Promise<Place[]> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    return runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "places.list",
        targetType: "place",
      });
      return this.deps.places!.listAllPlaces();
    });
  }

  async createPlaceAdmin(
    adminId: string,
    input: AdminPlaceCreateBody,
  ): Promise<Place> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    const created = await this.deps.places.createPlace(input);
    await runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "places.create",
        targetType: "place",
        targetId: created.id,
        metadata: { name: created.name },
      });
    });
    return created;
  }

  async updatePlaceAdmin(
    adminId: string,
    placeId: string,
    input: AdminPlaceUpdateBody,
  ): Promise<Place> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    const updated = await this.deps.places.updatePlace(placeId, input);
    await runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "places.update",
        targetType: "place",
        targetId: updated.id,
        metadata: { name: updated.name },
      });
    });
    return updated;
  }

  async deletePlaceAdmin(adminId: string, placeId: string): Promise<void> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    await this.deps.places.deletePlace(placeId);
    await runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "places.delete",
        targetType: "place",
        targetId: placeId,
      });
    });
  }

  async listPlaceSuggestionsAdmin(adminId: string): Promise<PlaceSuggestion[]> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    const items = await this.deps.places.listSuggestions();
    await runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: "places.suggestions.list",
        targetType: "place_suggestion",
      });
    });
    return items;
  }

  async decidePlaceSuggestionAdmin(
    adminId: string,
    suggestionId: string,
    input: AdminPlaceSuggestionDecisionBody,
  ): Promise<{ suggestion: PlaceSuggestion; place?: Place }> {
    if (!this.deps.places) throw badRequest("Places service not configured.");
    const outcome = await this.deps.places.decideSuggestion(suggestionId, input);
    await runUnitOfWork(this.deps, async (uow) => {
      await this.audit.append(uow.tx, {
        actorId: adminId,
        action: `places.suggestions.${outcome.suggestion.status}`,
        targetType: "place_suggestion",
        targetId: suggestionId,
      });
    });
    return outcome;
  }

  /** Scheduled cleanup: purge closed report evidence older than 90 days (ADR-14). */
  async purgeExpiredReportEvidence(
    now: Date = this.clock.now(),
  ): Promise<number> {
    return runUnitOfWork(this.deps, async (uow) => {
      const cutoff = new Date(now.getTime() - REPORT_EVIDENCE_PURGE_AGE_MS);
      return this.repo.purgeClosedReportEvidenceBefore(uow.tx, cutoff);
    });
  }
}
