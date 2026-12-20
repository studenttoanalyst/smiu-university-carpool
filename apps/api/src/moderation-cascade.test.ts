import { describe, expect, it } from "vitest";
import {
  createInMemoryAuditLog,
  EventBus,
  fixedClock,
  type TransactionManager,
} from "@smiu/platform";
import {
  createInMemoryIdentityRepository,
  IdentityAccessService,
  InMemoryFileStore,
} from "./modules/identity-access";
import {
  ChatService,
  createInMemoryChatRepository,
  registerChatEventListeners,
} from "./modules/chat";
import {
  createInMemoryNotificationRepository,
  NotificationsService,
  registerNotificationEventListeners,
} from "./modules/notifications";
import {
  createInMemorySeatRequestRepository,
  SeatRequestsService,
  registerSeatRequestEventListeners,
  registerSeatRequestModerationListeners,
} from "./modules/seat-requests";
import {
  createInMemoryTripsRepository,
  TripsService,
  registerTripsModerationListeners,
} from "./modules/trips";
import {
  createInMemorySafetyAdminRepository,
  SafetyAdminService,
} from "./modules/safety-admin";

function makeHarness() {
  const clock = fixedClock("2026-01-01T10:00:00.000Z");
  const eventBus = new EventBus();
  const log: string[] = [];
  const transactionManager: TransactionManager<unknown> = {
    async transaction(work) {
      log.push("begin");
      const result = await work(null);
      log.push("commit");
      return result;
    },
  };

  const identityRepo = createInMemoryIdentityRepository();
  const tripsRepo = createInMemoryTripsRepository();
  const seatRepo = createInMemorySeatRequestRepository();
  const chatRepo = createInMemoryChatRepository();
  const notificationRepo = createInMemoryNotificationRepository();
  const safetyRepo = createInMemorySafetyAdminRepository();
  const audit = createInMemoryAuditLog();
  const fileStore = new InMemoryFileStore();

  const identity = new IdentityAccessService({
    repo: identityRepo,
    transactionManager,
    eventBus,
    clock,
    fileStore,
    adminCredentials: { email: "admin@smiu.local", password: "admin" },
  });

  const trips = new TripsService({
    repo: tripsRepo,
    places: { placeById: () => null },
    identity,
    transactionManager,
    eventBus,
    clock,
  });

  const seatRequests = new SeatRequestsService({
    repo: seatRepo,
    trips,
    identity,
    transactionManager,
    eventBus,
    clock,
  });

  const chat = new ChatService({
    repo: chatRepo,
    identity,
    transactionManager,
    eventBus,
    clock,
  });

  const notifications = new NotificationsService({
    repo: notificationRepo,
    transactionManager,
    eventBus,
    clock,
  });

  const safetyAdmin = new SafetyAdminService({
    repo: safetyRepo,
    identity,
    chat,
    fileStore,
    audit,
    transactionManager,
    eventBus,
    clock,
  });

  registerSeatRequestEventListeners(eventBus, seatRequests);
  registerSeatRequestModerationListeners(eventBus, seatRequests);
  registerChatEventListeners(eventBus, chat);
  registerNotificationEventListeners(eventBus, notifications);
  registerTripsModerationListeners(eventBus, trips);

  return {
    clock,
    eventBus,
    log,
    identityRepo,
    tripsRepo,
    seatRepo,
    chatRepo,
    notificationRepo,
    safetyRepo,
    audit,
    identity,
    trips,
    seatRequests,
    chat,
    notifications,
    safetyAdmin,
  };
}

type Harness = ReturnType<typeof makeHarness>;

async function seedUser(
  harness: Harness,
  email: string,
): Promise<{ id: string; email: string }> {
  const user = await harness.identityRepo.insertUser(null, {
    email,
    accountStatus: "active",
  });
  await harness.identityRepo.insertProfile(null, {
    userId: user.id,
    fullName: email.split("@")[0]!,
  });
  return user;
}

let sessionCounter = 0;
async function seedSession(harness: Harness, userId: string): Promise<void> {
  sessionCounter += 1;
  await harness.identityRepo.insertSession(null, {
    userId,
    tokenHash: `hash-${sessionCounter}-${userId}`,
    kind: "mobile",
    lastUsedAt: new Date("2026-01-01T10:00:00.000Z"),
    expiresAt: new Date("2026-02-01T10:00:00.000Z"),
    createdAt: new Date("2026-01-01T10:00:00.000Z"),
  });
}

async function seedTrip(harness: Harness, driverId: string) {
  const now = new Date("2026-01-01T10:00:00.000Z");
  return harness.tripsRepo.insertTrip(null, {
    driverId,
    status: "active",
    departureTime: "08:00",
    seatsOffered: 2,
    seatsTaken: 0,
    contributionPkr: 100,
    vehicleType: "car",
    womenOnly: false,
    notes: null,
    createdAt: now,
    updatedAt: now,
  });
}

async function adminIdOf(harness: Harness): Promise<string> {
  const session = await harness.identity.adminLogin({
    email: "admin@smiu.local",
    password: "admin",
  });
  return session.user.id;
}

describe("admin moderation cascade", () => {
  it("suspends a driver atomically: sessions deleted, trips paused, chats read-only, audit logged", async () => {
    const harness = makeHarness();
    const driver = await seedUser(harness, "driver@example.com");
    const rider = await seedUser(harness, "rider@example.com");
    const adminId = await adminIdOf(harness);
    await seedSession(harness, driver.id);
    await seedSession(harness, rider.id);

    const trip = await seedTrip(harness, driver.id);
    const request = await harness.seatRequests.request(rider.id, {
      tripId: trip.id,
    });
    await harness.seatRequests.accept(driver.id, request.id);

    const conversations = await harness.chat.listConversations(rider.id);
    expect(conversations).toHaveLength(1);
    const conversationId = conversations[0]!.id;

    const result = await harness.safetyAdmin.moderate(adminId, driver.id, {
      action: "suspend",
      reason: "Complaint review",
    });
    expect(result.action).toBe("suspend");
    expect(result.user.accountStatus).toBe("suspended");

    // Identity cascade.
    expect(harness.identityRepo.state.users.get(driver.id)!.accountStatus).toBe(
      "suspended",
    );
    const driverSessions = [...harness.identityRepo.state.sessions.values()].filter(
      (row) => row.userId === driver.id,
    );
    expect(driverSessions).toHaveLength(0);
    // Other users' sessions are untouched.
    expect(
      [...harness.identityRepo.state.sessions.values()].some(
        (row) => row.userId === rider.id,
      ),
    ).toBe(true);

    // Trips and chat cascade.
    expect(harness.tripsRepo.state.trips.get(trip.id)!.status).toBe("paused");
    expect(harness.chatRepo.state.conversations.get(conversationId)!.readOnly).toBe(
      true,
    );

    // Notification + moderation record + audit entry.
    const inbox = await harness.notifications.list(driver.id);
    expect(inbox.items.some((item) => item.type === "account_suspended")).toBe(
      true,
    );
    expect(harness.safetyRepo.state.moderationActions.size).toBe(1);
    expect([...harness.safetyRepo.state.moderationActions.values()][0]).toMatchObject({
      actorId: adminId,
      targetUserId: driver.id,
      action: "suspend",
    });
    const auditEntries = await harness.safetyAdmin.listAuditLog(adminId);
    expect(auditEntries.map((entry) => entry.action)).toContain("user.suspend");
    expect(harness.log).toContain("begin");
    expect(harness.log).toContain("commit");
  });

  it("bans a rider: open requests end, accepted seat is released, sessions deleted, hash stored", async () => {
    const harness = makeHarness();
    const driver = await seedUser(harness, "driver2@example.com");
    const rider = await seedUser(harness, "rider2@example.com");
    const adminId = await adminIdOf(harness);
    await seedSession(harness, rider.id);

    const trip1 = await seedTrip(harness, driver.id);
    const acceptedRequest = await harness.seatRequests.request(rider.id, {
      tripId: trip1.id,
    });
    await harness.seatRequests.accept(driver.id, acceptedRequest.id);
    expect(harness.tripsRepo.state.trips.get(trip1.id)!.seatsTaken).toBe(1);

    const trip2 = await seedTrip(harness, driver.id);
    const pendingRequest = await harness.seatRequests.request(rider.id, {
      tripId: trip2.id,
    });

    const conversations = await harness.chat.listConversations(rider.id);
    expect(conversations).toHaveLength(1);

    const result = await harness.safetyAdmin.moderate(adminId, rider.id, {
      action: "ban",
      reason: "Abuse",
    });
    expect(result.user.accountStatus).toBe("banned");
    expect(harness.identityRepo.state.users.get(rider.id)!.accountStatus).toBe(
      "banned",
    );
    expect(harness.identityRepo.state.bannedEmails.size).toBe(1);
    expect(
      [...harness.identityRepo.state.sessions.values()].filter(
        (row) => row.userId === rider.id,
      ),
    ).toHaveLength(0);

    expect(harness.seatRepo.state.get(acceptedRequest.id)!.status).toBe(
      "removed",
    );
    expect(harness.seatRepo.state.get(pendingRequest.id)!.status).toBe(
      "cancelled",
    );
    expect(harness.tripsRepo.state.trips.get(trip1.id)!.seatsTaken).toBe(0);
    expect(harness.chatRepo.state.conversations.get(conversations[0]!.id)!.readOnly).toBe(
      true,
    );

    const inbox = await harness.notifications.list(rider.id);
    expect(inbox.items.some((item) => item.type === "account_banned")).toBe(true);
    const auditEntries = await harness.safetyAdmin.listAuditLog(adminId);
    expect(auditEntries.map((entry) => entry.action)).toContain("user.ban");
  });

  it("bans a driver (trip removed and requests closed) and reinstates the account", async () => {
    const harness = makeHarness();
    const driver = await seedUser(harness, "driver3@example.com");
    const rider = await seedUser(harness, "rider3@example.com");
    const adminId = await adminIdOf(harness);

    const trip = await seedTrip(harness, driver.id);
    const request = await harness.seatRequests.request(rider.id, {
      tripId: trip.id,
    });
    await harness.seatRequests.accept(driver.id, request.id);
    const conversationId = (await harness.chat.listConversations(rider.id))[0]!.id;

    await harness.safetyAdmin.moderate(adminId, driver.id, {
      action: "ban",
      reason: "Fraud",
    });
    expect(harness.identityRepo.state.users.get(driver.id)!.accountStatus).toBe(
      "banned",
    );
    expect(harness.tripsRepo.state.trips.get(trip.id)!.status).toBe("removed");
    expect(harness.seatRepo.state.get(request.id)!.status).toBe("removed");
    expect(harness.chatRepo.state.conversations.get(conversationId)!.readOnly).toBe(
      true,
    );

    const reinstated = await harness.safetyAdmin.moderate(adminId, driver.id, {
      action: "reinstate",
    });
    expect(reinstated.user.accountStatus).toBe("active");
    expect(harness.identityRepo.state.users.get(driver.id)!.accountStatus).toBe(
      "active",
    );
    // AccountReinstated clears the moderation read-only flag.
    expect(harness.chatRepo.state.conversations.get(conversationId)!.readOnly).toBe(
      false,
    );
    const inbox = await harness.notifications.list(driver.id);
    expect(inbox.items.some((item) => item.type === "account_reinstated")).toBe(
      true,
    );
    const auditEntries = await harness.safetyAdmin.listAuditLog(adminId);
    expect(auditEntries.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(["user.ban", "user.reinstate"]),
    );
  });
});
