import type { Place } from "@smiu/contract";
import {
  EventBus,
  createInMemoryAuditLog,
  type TransactionManager,
} from "@smiu/platform";
import {
  ConsoleOtpSender,
  createInMemoryIdentityRepository,
  IdentityAccessService,
} from "./modules/identity-access";
import { PlacesService } from "./modules/places";
import { createInMemoryTripsRepository, TripsService } from "./modules/trips";
import {
  createInMemorySeatRequestRepository,
  SeatRequestsService,
} from "./modules/seat-requests";
import { ChatService, createInMemoryChatRepository } from "./modules/chat";
import {
  createInMemoryNotificationRepository,
  NotificationsService,
} from "./modules/notifications";
import {
  createInMemorySafetyAdminRepository,
  SafetyAdminService,
} from "./modules/safety-admin";
import { InMemoryFileStore } from "./modules/identity-access";

export const API_SERVICES = Symbol("API_SERVICES");

export interface ApiServices {
  eventBus: EventBus;
  fileStore: InMemoryFileStore;
  identity: IdentityAccessService<unknown>;
  places: PlacesService;
  trips: TripsService<unknown>;
  seatRequests: SeatRequestsService<unknown>;
  chat: ChatService<unknown>;
  notifications: NotificationsService<unknown>;
  safetyAdmin: SafetyAdminService<unknown>;
}

/**
 * Compose the in-memory adapters for local/demo use. Modules are wired only
 * through their public index.ts entry points (ADR-02).
 */
export function createApiServices(): ApiServices {
  const eventBus = new EventBus();
  const transactionManager: TransactionManager<unknown> = {
    async transaction(work) {
      return work(null);
    },
  };
  const fileStore = new InMemoryFileStore();

  const identity = new IdentityAccessService<unknown>({
    repo: createInMemoryIdentityRepository(),
    transactionManager,
    eventBus,
    fileStore,
    otpSender: new ConsoleOtpSender(),
  });

  const places = new PlacesService();

  const trips = new TripsService<unknown>({
    repo: createInMemoryTripsRepository(),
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
    repo: createInMemorySeatRequestRepository(),
    trips,
    identity,
    transactionManager,
    eventBus,
  });

  const chat = new ChatService<unknown>({
    repo: createInMemoryChatRepository(),
    identity,
    transactionManager,
    eventBus,
  });

  const notifications = new NotificationsService<unknown>({
    repo: createInMemoryNotificationRepository(),
    transactionManager,
    eventBus,
  });

  const safetyAdmin = new SafetyAdminService<unknown>({
    repo: createInMemorySafetyAdminRepository(),
    identity,
    chat,
    fileStore,
    audit: createInMemoryAuditLog(),
    transactionManager,
    eventBus,
  });

  return {
    eventBus,
    fileStore,
    identity,
    places,
    trips,
    seatRequests,
    chat,
    notifications,
    safetyAdmin,
  };
}
