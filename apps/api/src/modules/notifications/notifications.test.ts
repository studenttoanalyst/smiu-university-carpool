import { describe, expect, it } from "vitest";
import {
  EventBus,
  advanceableClock,
  type TransactionManager,
} from "@smiu/platform";
import {
  createInMemoryNotificationRepository,
  NotificationsService,
  registerNotificationEventListeners,
} from "./index";

function passThroughManager(): TransactionManager<unknown> {
  return {
    async transaction(work) {
      return work(null);
    },
  };
}

function makeService() {
  const clock = advanceableClock("2026-01-01T10:00:00.000Z");
  const repo = createInMemoryNotificationRepository();
  const eventBus = new EventBus();
  const service = new NotificationsService({
    repo,
    transactionManager: passThroughManager(),
    eventBus,
    clock: clock.clock,
  });
  return { clock, repo, eventBus, service };
}

describe("notifications unread count", () => {
  it("lists items newest first and counts only the user's unread items", async () => {
    const { clock, service } = makeService();
    const userA = "user-a";
    const userB = "user-b";

    await service.create({
      userId: userA,
      type: "seat_accepted",
      title: "First",
    });
    clock.advance(1000);
    await service.create({
      userId: userA,
      type: "seat_accepted",
      title: "Second",
      body: "Details",
    });
    clock.advance(1000);
    await service.create({
      userId: userB,
      type: "seat_accepted",
      title: "Other user",
    });
    clock.advance(1000);
    await service.create({
      userId: userA,
      type: "seat_ended",
      title: "Third",
    });

    const inbox = await service.list(userA);
    expect(inbox.unreadCount).toBe(3);
    expect(inbox.items.map((item) => item.title)).toEqual([
      "Third",
      "Second",
      "First",
    ]);
    expect(inbox.items[1]!.body).toBe("Details");

    const firstId = inbox.items.find((item) => item.title === "First")!.id;
    await service.markRead(userA, firstId);

    const afterRead = await service.list(userA);
    expect(afterRead.unreadCount).toBe(2);
    expect(afterRead.items.find((item) => item.id === firstId)!.read).toBe(true);
    expect(await service.unreadCount(userA)).toBe(2);
    expect(await service.unreadCount(userB)).toBe(1);

    // Marking read is idempotent.
    await service.markRead(userA, firstId);
    expect(await service.unreadCount(userA)).toBe(2);

    // Another user's notification looks missing (ADR-03).
    const otherId = (await service.list(userB)).items[0]!.id;
    await expect(service.markRead(userA, otherId)).rejects.toMatchObject({
      code: "NOT_FOUND",
      statusCode: 404,
    });
  });

  it("creates notifications from domain event listeners", async () => {
    const { service, eventBus } = makeService();
    registerNotificationEventListeners(eventBus, service);

    await eventBus.publish({
      type: "SeatAccepted",
      payload: {
        requestId: "req-1",
        tripId: "trip-1",
        riderId: "rider-1",
        driverId: "driver-1",
      },
    });
    await eventBus.publish({
      type: "AccountSuspended",
      payload: { userId: "rider-1" },
    });

    const inbox = await service.list("rider-1");
    expect(inbox.unreadCount).toBe(2);
    expect(inbox.items.map((item) => item.type).sort()).toEqual([
      "account_suspended",
      "seat_accepted",
    ]);
    expect((await service.list("driver-1")).unreadCount).toBe(0);
  });
});
