import {
  ChatMessageBodySchema,
  ChatMessagesQuerySchema,
  type ChatMessage,
  type ChatMessageBody,
  type ChatMessagesQuery,
  type Conversation,
} from "@smiu/contract";
import {
  forbidden,
  notFound,
  runUnitOfWork,
  systemClock,
  type Clock,
  type DomainEvent,
  type EventBus,
  type TransactionManager,
} from "@smiu/platform";
import type {
  UserProfileView,
  VisibilityScope,
  VisibilityTarget,
} from "../identity-access";
import type {
  ChatRepository,
  ConversationRecord,
  MessageRecord,
} from "./repository";

export const CHAT_PURGE_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export interface ChatIdentityPort<Tx> {
  visibilityScope(tx: Tx, viewerId: string): Promise<VisibilityScope>;
  canChat(scope: VisibilityScope, target: VisibilityTarget): boolean;
  getUserProfileInTx(tx: Tx, userId: string): Promise<UserProfileView | null>;
}

export interface ChatServiceDeps<Tx> {
  repo: ChatRepository<Tx>;
  identity: ChatIdentityPort<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export function toContractMessage(record: MessageRecord): ChatMessage {
  return {
    id: record.id,
    conversationId: record.conversationId,
    senderId: record.senderId,
    sequenceNumber: record.sequenceNumber,
    clientMessageId: record.clientMessageId,
    body: record.body,
    createdAt: record.createdAt.toISOString(),
  };
}

export class ChatService<Tx = unknown> {
  private readonly deps: ChatServiceDeps<Tx>;
  private readonly repo: ChatRepository<Tx>;
  private readonly identity: ChatIdentityPort<Tx>;
  private readonly clock: Clock;

  constructor(deps: ChatServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.identity = deps.identity;
    this.clock = deps.clock ?? systemClock;
  }

  async listConversations(userId: string): Promise<Conversation[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const conversations = await this.repo.listConversationsForUser(
        tx,
        userId,
      );
      const result: Conversation[] = [];
      for (const conversation of conversations) {
        const lastSequenceNumber = await this.repo.getLastSequenceNumber(
          tx,
          conversation.id,
        );
        result.push({
          id: conversation.id,
          tripId: conversation.tripId,
          driverId: conversation.driverId,
          riderId: conversation.riderId,
          readOnly: conversation.readOnly,
          lastSequenceNumber,
          createdAt: conversation.createdAt.toISOString(),
        });
      }
      return result;
    });
  }

  async send(
    senderId: string,
    conversationId: string,
    input: ChatMessageBody,
  ): Promise<ChatMessage> {
    const parsed = ChatMessageBodySchema.parse(input);
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      // Lock the conversation row to serialize sequence allocation (ADR-06).
      const conversation = await this.repo.findConversationByIdForUpdate(
        tx,
        conversationId,
      );
      if (
        !conversation ||
        (conversation.driverId !== senderId &&
          conversation.riderId !== senderId)
      ) {
        throw notFound("Conversation not found.");
      }

      // Duplicate retries return the original message (ADR-07).
      const existing = await this.repo.findMessageByClientMessageId(
        tx,
        conversationId,
        senderId,
        parsed.clientMessageId,
      );
      if (existing) return toContractMessage(existing);

      if (conversation.readOnly) {
        throw forbidden("Chat is read-only.");
      }

      const otherId =
        senderId === conversation.driverId
          ? conversation.riderId
          : conversation.driverId;
      const [senderProfile, otherProfile] = await Promise.all([
        this.identity.getUserProfileInTx(tx, senderId),
        this.identity.getUserProfileInTx(tx, otherId),
      ]);
      if (
        !senderProfile ||
        senderProfile.accountStatus !== "active" ||
        !otherProfile ||
        otherProfile.accountStatus !== "active"
      ) {
        throw forbidden("Chat is read-only.");
      }
      const scope = await this.identity.visibilityScope(tx, senderId);
      const allowed = this.identity.canChat(scope, {
        ownerId: otherId,
        ownerAccountStatus: otherProfile.accountStatus,
      });
      if (!allowed) {
        throw forbidden("Chat is read-only.");
      }

      const now = this.clock.now();
      const sequence =
        (await this.repo.getLastSequenceNumber(tx, conversationId)) + 1;
      const record = await this.repo.insertMessage(tx, {
        conversationId,
        senderId,
        sequenceNumber: sequence,
        clientMessageId: parsed.clientMessageId,
        body: parsed.body,
        createdAt: now,
      });
      await this.repo.touchConversation(tx, conversationId, now);
      return toContractMessage(record);
    });
  }

  async messagesAfter(
    userId: string,
    conversationId: string,
    query: Partial<ChatMessagesQuery> | undefined,
  ): Promise<ChatMessage[]> {
    const parsed = ChatMessagesQuerySchema.parse(query ?? {});
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const conversation = await this.repo.findConversationById(
        tx,
        conversationId,
      );
      if (
        !conversation ||
        (conversation.driverId !== userId && conversation.riderId !== userId)
      ) {
        throw notFound("Conversation not found.");
      }
      const messages = await this.repo.listMessagesAfter(
        tx,
        conversationId,
        parsed.afterSeq,
      );
      return messages.map(toContractMessage);
    });
  }

  /** Snapshot used by safety-admin as report evidence. */
  async evidenceSnapshot(
    tx: Tx,
    conversationId: string,
  ): Promise<Record<string, unknown> | null> {
    const conversation = await this.repo.findConversationById(
      tx,
      conversationId,
    );
    if (!conversation) return null;
    const messages = await this.repo.listMessagesAfter(tx, conversationId, 0);
    return {
      conversationId: conversation.id,
      tripId: conversation.tripId,
      driverId: conversation.driverId,
      riderId: conversation.riderId,
      messages: messages.map(toContractMessage),
    };
  }

  async purgeExpired(now: Date = this.clock.now()): Promise<number> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const cutoff = new Date(now.getTime() - CHAT_PURGE_AGE_MS);
      const conversations = await this.repo.listAllConversations(tx);
      let purged = 0;
      for (const conversation of conversations) {
        const lastMessageAt =
          (await this.repo.getLastMessageAt(tx, conversation.id)) ??
          conversation.createdAt;
        if (lastMessageAt.getTime() <= cutoff.getTime()) {
          await this.repo.deleteConversation(tx, conversation.id);
          purged += 1;
        }
      }
      return purged;
    });
  }

  // --- In-transaction event handlers (touch only chat tables) ---

  async ensureConversationInTx(
    tx: Tx,
    input: { tripId: string; driverId: string; riderId: string },
  ): Promise<ConversationRecord> {
    const existing = await this.repo.findConversationByTripPair(
      tx,
      input.tripId,
      input.driverId,
      input.riderId,
    );
    if (existing) {
      if (existing.readOnly) {
        await this.repo.setConversationReadOnly(tx, existing.id, false);
        return { ...existing, readOnly: false };
      }
      return existing;
    }
    const now = this.clock.now();
    return this.repo.insertConversation(tx, {
      tripId: input.tripId,
      driverId: input.driverId,
      riderId: input.riderId,
      readOnly: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  async markReadOnlyForTripRiderInTx(
    tx: Tx,
    tripId: string,
    riderId: string,
    readOnly: boolean,
  ): Promise<void> {
    await this.repo.setReadOnlyForTripRider(tx, tripId, riderId, readOnly);
  }

  async markReadOnlyForPairInTx(
    tx: Tx,
    userA: string,
    userB: string,
    readOnly: boolean,
  ): Promise<void> {
    await this.repo.setReadOnlyForPair(tx, userA, userB, readOnly);
  }

  async markReadOnlyForUserInTx(
    tx: Tx,
    userId: string,
    readOnly: boolean,
  ): Promise<void> {
    await this.repo.setReadOnlyForUser(tx, userId, readOnly);
  }
}

export function registerChatEventListeners<Tx>(
  eventBus: EventBus,
  service: ChatService<Tx>,
): () => void {
  const unsubscribers: Array<() => void> = [];

  unsubscribers.push(
    eventBus.subscribe("SeatAccepted", async (event, context) => {
      const { tripId, driverId, riderId } = event.payload;
      if (!tripId || !driverId || !riderId) return;
      await service.ensureConversationInTx(context.tx as Tx, {
        tripId,
        driverId,
        riderId,
      });
    }),
  );

  unsubscribers.push(
    eventBus.subscribe("SeatEnded", async (event, context) => {
      const { tripId, riderId } = event.payload;
      if (!tripId || !riderId) return;
      await service.markReadOnlyForTripRiderInTx(
        context.tx as Tx,
        tripId,
        riderId,
        true,
      );
    }),
  );

  unsubscribers.push(
    eventBus.subscribe("UserBlocked", async (event, context) => {
      const { blockerId, blockedId } = event.payload;
      if (!blockerId || !blockedId) return;
      await service.markReadOnlyForPairInTx(
        context.tx as Tx,
        blockerId,
        blockedId,
        true,
      );
    }),
  );

  for (const type of [
    "AccountSuspended",
    "AccountBanned",
    "AccountDeleted",
  ] as const) {
    unsubscribers.push(
      eventBus.subscribe(type, async (event, context) => {
        const userId = event.payload.userId;
        if (!userId) return;
        await service.markReadOnlyForUserInTx(
          context.tx as Tx,
          userId,
          true,
        );
      }),
    );
  }

  unsubscribers.push(
    eventBus.subscribe("AccountReinstated", async (event, context) => {
      const userId = event.payload.userId;
      if (!userId) return;
      await service.markReadOnlyForUserInTx(
        context.tx as Tx,
        userId,
        false,
      );
    }),
  );

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}
