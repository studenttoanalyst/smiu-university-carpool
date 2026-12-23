import type { Place } from "@smiu/contract";
import {
  EventBus,
  ScheduledJobRunner,
  createDrizzleAuditLog,
  createDrizzleSettingStore,
  createInMemoryAuditLog,
  createInMemorySettingStore,
  type TransactionManager,
} from "@smiu/platform";
import { createDatabaseConnection, type DrizzleTx } from "./db";
import {
  ConsoleOtpSender,
  DiskFileStore,
  IdentityAccessService,
  InMemoryFileStore,
  SmtpOtpSender,
  createDrizzleIdentityRepository,
  createInMemoryIdentityRepository,
  type FileStore,
  type OtpSender,
} from "./modules/identity-access";
import {
  PlacesService,
  createDrizzlePlaceRepository,
  createDrizzlePlaceSuggestionRepository,
} from "./modules/places";
import {
  TripsService,
  createDrizzleTripsRepository,
  createInMemoryTripsRepository,
} from "./modules/trips";
import {
  SeatRequestsService,
  createDrizzleSeatRequestRepository,
  createInMemorySeatRequestRepository,
} from "./modules/seat-requests";
import {
  ChatService,
  createDrizzleChatRepository,
  createInMemoryChatRepository,
} from "./modules/chat";
import {
  NotificationsService,
  createDrizzleNotificationRepository,
  createInMemoryNotificationRepository,
} from "./modules/notifications";
import {
  SafetyAdminService,
  createDrizzleSafetyAdminRepository,
  createInMemorySafetyAdminRepository,
} from "./modules/safety-admin";

export const API_SERVICES = Symbol("API_SERVICES");

export interface ApiServices {
  eventBus: EventBus;
  fileStore: FileStore;
  scheduler: ScheduledJobRunner;
  identity: IdentityAccessService<DrizzleTx | unknown>;
  places: PlacesService;
  trips: TripsService<DrizzleTx | unknown>;
  seatRequests: SeatRequestsService<DrizzleTx | unknown>;
  chat: ChatService<DrizzleTx | unknown>;
  notifications: NotificationsService<DrizzleTx | unknown>;
  safetyAdmin: SafetyAdminService<DrizzleTx | unknown>;
  close?: () => Promise<void>;
}

function buildOtpSender(): OtpSender {
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  if (gmailUser && gmailPass) {
    return new SmtpOtpSender({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailPass,
      from: process.env.SMTP_FROM ?? gmailUser,
    });
  }
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (smtpHost && smtpUser && smtpPass) {
    return new SmtpOtpSender({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      user: smtpUser,
      pass: smtpPass,
      from: process.env.SMTP_FROM ?? smtpUser,
    });
  }
  return new ConsoleOtpSender();
}

export interface CreateApiServicesOptions {
  useInMemory?: boolean;
}

/**
 * Compose PostgreSQL/Drizzle adapters (or in-memory adapters when explicitly
 * requested for isolated tests). Modules are wired only through their public
 * index.ts entry points (ADR-02).
 */
export function createApiServices(
  options: CreateApiServicesOptions = {},
): ApiServices {
  const eventBus = new EventBus();
  const databaseUrl = process.env.DATABASE_URL;
  const useInMemory =
    options.useInMemory === true ||
    process.env.USE_IN_MEMORY_DB === "1" ||
    !databaseUrl;

  const dbConn = useInMemory ? null : createDatabaseConnection(databaseUrl!);
  const transactionManager: TransactionManager<unknown> = dbConn
    ? (dbConn.transactionManager as TransactionManager<unknown>)
    : {
        async transaction(work) {
          return work(null);
        },
      };

  const fileStore: FileStore = useInMemory
    ? new InMemoryFileStore()
    : new DiskFileStore();
  const otpSender = buildOtpSender();

  const identity = new IdentityAccessService<unknown>({
    repo: dbConn
      ? (createDrizzleIdentityRepository(dbConn.db) as never)
      : createInMemoryIdentityRepository(),
    transactionManager,
    eventBus,
    fileStore,
    otpSender,
  });

  const places = new PlacesService(
    dbConn
      ? {
          placeRepository: createDrizzlePlaceRepository(dbConn.db),
          suggestionRepository: createDrizzlePlaceSuggestionRepository(dbConn.db),
        }
      : {},
  );

  const trips = new TripsService<unknown>({
    repo: dbConn
      ? (createDrizzleTripsRepository(dbConn.db) as never)
      : createInMemoryTripsRepository(),
    places: {
      placeById(id: string): Place | null {
        return places.placeById(id);
      },
    },
    identity,
    transactionManager,
    eventBus,
  });

  const seatRequests = new SeatRequestsService<unknown>({
    repo: dbConn
      ? (createDrizzleSeatRequestRepository(dbConn.db) as never)
      : createInMemorySeatRequestRepository(),
    trips,
    identity,
    transactionManager,
    eventBus,
  });

  const chat = new ChatService<unknown>({
    repo: dbConn
      ? (createDrizzleChatRepository(dbConn.db) as never)
      : createInMemoryChatRepository(),
    identity,
    transactionManager,
    eventBus,
  });

  const notifications = new NotificationsService<unknown>({
    repo: dbConn
      ? (createDrizzleNotificationRepository(dbConn.db) as never)
      : createInMemoryNotificationRepository(),
    transactionManager,
    eventBus,
  });

  const safetyAdmin = new SafetyAdminService<unknown>({
    repo: dbConn
      ? (createDrizzleSafetyAdminRepository(dbConn.db) as never)
      : createInMemorySafetyAdminRepository(),
    identity,
    chat,
    trips,
    seatRequests,
    places,
    settings: dbConn
      ? createDrizzleSettingStore(dbConn.db)
      : createInMemorySettingStore(),
    fileStore,
    audit: dbConn
      ? createDrizzleAuditLog(dbConn.db)
      : createInMemoryAuditLog(),
    transactionManager,
    eventBus,
  });

  const scheduler = new ScheduledJobRunner({
    tickIntervalMs: 60_000,
    onError: (job, error) => {
      console.error(`[scheduler] job "${job.name}" failed:`, error);
    },
  });

  const ONE_HOUR = 60 * 60 * 1000;
  const ONE_DAY = 24 * ONE_HOUR;

  // 7 scheduled retention/expiry jobs (ADR-14)
  scheduler.register({
    name: "expire-pending-requests",
    intervalMs: ONE_HOUR,
    run: async ({ clock }) => {
      await seatRequests.expirePendingRequests(clock.now());
    },
  });
  scheduler.register({
    name: "purge-old-chats",
    intervalMs: ONE_DAY,
    run: async ({ clock }) => {
      await chat.purgeExpired(clock.now());
    },
  });
  scheduler.register({
    name: "purge-report-evidence",
    intervalMs: ONE_DAY,
    run: async ({ clock }) => {
      await safetyAdmin.purgeExpiredReportEvidence(clock.now());
    },
  });
  scheduler.register({
    name: "sweep-leftover-cards",
    intervalMs: ONE_HOUR,
    run: async () => {
      await identity.sweepLeftoverCardImages();
    },
  });
  scheduler.register({
    name: "remove-expired-otps",
    intervalMs: 15 * 60 * 1000,
    run: async ({ clock }) => {
      await identity.removeExpiredOtps(clock.now());
    },
  });
  scheduler.register({
    name: "auto-pause-stale-trips",
    intervalMs: ONE_DAY,
    run: async ({ clock }) => {
      await trips.autoPauseStaleTrips(clock.now());
    },
  });
  scheduler.register({
    name: "seat-drift-check",
    intervalMs: ONE_HOUR,
    run: async () => {
      await seatRequests.checkSeatDrift();
    },
  });

  return {
    eventBus,
    fileStore,
    scheduler,
    identity,
    places,
    trips,
    seatRequests,
    chat,
    notifications,
    safetyAdmin,
    ...(dbConn ? { close: () => dbConn.close() } : {}),
  };
}
