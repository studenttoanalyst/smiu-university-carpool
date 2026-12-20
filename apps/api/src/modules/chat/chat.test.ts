import { describe, expect, it } from "vitest";
import { EventBus, fixedClock, type TransactionManager } from "@smiu/platform";
import {
  createInMemoryIdentityRepository,
  IdentityAccessService,
} from "../identity-access";
import {
  ChatService,
  createInMemoryChatRepository,
  registerChatEventListeners,
} from "./index";

const CLIENT_1 = "11111111-1111-4111-8111-111111111111";
const CLIENT_2 = "22222222-2222-4222-8222-222222222222";
const CLIENT_3 = "33333333-3333-4333-8333-333333333333";

function passThroughManager(): TransactionManager<unknown> {
  return {
    async transaction(work) {
      return work(null);
    },
  };
}

function makeHarness() {
  const clock = fixedClock("2026-01-01T10:00:00.000Z");
  const eventBus = new EventBus();
  const transactionManager = passThroughManager();
  const chatRepo = createInMemoryChatRepository();
  const identityRepo = createInMemoryIdentityRepository();
  const identity = new IdentityAccessService({
    repo: identityRepo,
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
  return { clock, eventBus, chatRepo, identityRepo, identity, chat };
}

async function seedUser(
  repo: ReturnType<typeof createInMemoryIdentityRepository>,
  email: string,
  gender: "female" | "male" | "not_specified" = "not_specified",
) {
  const user = await repo.insertUser(null, { email, accountStatus: "active" });
  await repo.insertProfile(null, {
    userId: user.id,
    fullName: email.split("@")[0]!,
    gender,
  });
  return user;
}

describe("chat ordering and idempotency", () => {
  it("allocates consecutive sequence numbers and returns the original message on duplicate retries", async () => {
    const harness = makeHarness();
    const driver = await seedUser(harness.identityRepo, "driver@example.com");
    const rider = await seedUser(harness.identityRepo, "rider@example.com");
    const outsider = await seedUser(harness.identityRepo, "outsider@example.com");

    const conversation = await harness.chat.ensureConversationInTx(null, {
      tripId: "trip-1",
      driverId: driver.id,
      riderId: rider.id,
    });

    const first = await harness.chat.send(driver.id, conversation.id, {
      clientMessageId: CLIENT_1,
      body: "first",
    });
    expect(first.sequenceNumber).toBe(1);

    // Duplicate retry returns the original row and does not allocate a new sequence.
    const duplicate = await harness.chat.send(driver.id, conversation.id, {
      clientMessageId: CLIENT_1,
      body: "first",
    });
    expect(duplicate.id).toBe(first.id);
    expect(duplicate.sequenceNumber).toBe(1);
    expect(harness.chatRepo.state.messages.size).toBe(1);

    const second = await harness.chat.send(rider.id, conversation.id, {
      clientMessageId: CLIENT_2,
      body: "second",
    });
    const third = await harness.chat.send(driver.id, conversation.id, {
      clientMessageId: CLIENT_3,
      body: "third",
    });
    expect([first.sequenceNumber, second.sequenceNumber, third.sequenceNumber]).toEqual([
      1, 2, 3,
    ]);

    // A retry after later messages still returns the original sequence number.
    const lateRetry = await harness.chat.send(driver.id, conversation.id, {
      clientMessageId: CLIENT_1,
      body: "first",
    });
    expect(lateRetry.id).toBe(first.id);
    expect(lateRetry.sequenceNumber).toBe(1);
    expect(harness.chatRepo.state.messages.size).toBe(3);

    const afterOne = await harness.chat.messagesAfter(driver.id, conversation.id, {
      afterSeq: 1,
    });
    expect(afterOne.map((message) => message.sequenceNumber)).toEqual([2, 3]);
    expect(afterOne.map((message) => message.body)).toEqual(["second", "third"]);

    const afterTwo = await harness.chat.messagesAfter(rider.id, conversation.id, {
      afterSeq: 2,
    });
    expect(afterTwo.map((message) => message.sequenceNumber)).toEqual([3]);

    const afterEnd = await harness.chat.messagesAfter(driver.id, conversation.id, {
      afterSeq: 3,
    });
    expect(afterEnd).toEqual([]);

    const conversations = await harness.chat.listConversations(driver.id);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      id: conversation.id,
      readOnly: false,
      lastSequenceNumber: 3,
    });

    // Non-participants get the same 404 as a missing conversation (ADR-03).
    await expect(
      harness.chat.messagesAfter(outsider.id, conversation.id, { afterSeq: 0 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    await expect(
      harness.chat.send(outsider.id, conversation.id, {
        clientMessageId: "55555555-5555-4555-8555-555555555555",
        body: "intrude",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
  });

  it("rejects sends when the chat is read-only (ended, blocked or suspended)", async () => {
    const endedHarness = makeHarness();
    const driver = await seedUser(endedHarness.identityRepo, "d@example.com");
    const rider = await seedUser(endedHarness.identityRepo, "r@example.com");
    const endedConversation = await endedHarness.chat.ensureConversationInTx(null, {
      tripId: "trip-ended",
      driverId: driver.id,
      riderId: rider.id,
    });
    await endedHarness.chat.markReadOnlyForTripRiderInTx(
      null,
      "trip-ended",
      rider.id,
      true,
    );
    await expect(
      endedHarness.chat.send(driver.id, endedConversation.id, {
        clientMessageId: CLIENT_1,
        body: "hello",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Blocked pairs are read-only even if the stored flag is clear.
    const blockedHarness = makeHarness();
    const d2 = await seedUser(blockedHarness.identityRepo, "d2@example.com");
    const r2 = await seedUser(blockedHarness.identityRepo, "r2@example.com");
    const blockedConversation = await blockedHarness.chat.ensureConversationInTx(null, {
      tripId: "trip-blocked",
      driverId: d2.id,
      riderId: r2.id,
    });
    await blockedHarness.identity.blockUser(d2.id, r2.id);
    await expect(
      blockedHarness.chat.send(d2.id, blockedConversation.id, {
        clientMessageId: CLIENT_2,
        body: "hello",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Suspended participants cannot send or be messaged.
    const suspendedHarness = makeHarness();
    const d3 = await seedUser(suspendedHarness.identityRepo, "d3@example.com");
    const r3 = await seedUser(suspendedHarness.identityRepo, "r3@example.com");
    const suspendedConversation = await suspendedHarness.chat.ensureConversationInTx(null, {
      tripId: "trip-suspended",
      driverId: d3.id,
      riderId: r3.id,
    });
    await suspendedHarness.identity.suspend(r3.id, "test");
    await expect(
      suspendedHarness.chat.send(d3.id, suspendedConversation.id, {
        clientMessageId: CLIENT_3,
        body: "hello",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
  });

  it("opens conversations on SeatAccepted and closes them on SeatEnded", async () => {
    const harness = makeHarness();
    const driver = await seedUser(harness.identityRepo, "d4@example.com");
    const rider = await seedUser(harness.identityRepo, "r4@example.com");
    registerChatEventListeners(harness.eventBus, harness.chat);

    await harness.eventBus.publish({
      type: "SeatAccepted",
      payload: {
        requestId: "req-1",
        tripId: "trip-event",
        driverId: driver.id,
        riderId: rider.id,
      },
    });
    const conversations = await harness.chat.listConversations(rider.id);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      tripId: "trip-event",
      readOnly: false,
    });

    await harness.eventBus.publish({
      type: "SeatEnded",
      payload: {
        requestId: "req-1",
        tripId: "trip-event",
        riderId: rider.id,
      },
    });
    const afterEnd = await harness.chat.listConversations(rider.id);
    expect(afterEnd[0]!.readOnly).toBe(true);
  });
});
