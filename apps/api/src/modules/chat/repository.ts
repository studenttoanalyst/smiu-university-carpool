import { randomUUID } from "node:crypto";

export interface ConversationRecord {
  id: string;
  tripId: string;
  driverId: string;
  riderId: string;
  readOnly: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  sequenceNumber: number;
  clientMessageId: string;
  body: string;
  createdAt: Date;
}

export interface ChatRepository<Tx = unknown> {
  findConversationById(tx: Tx, id: string): Promise<ConversationRecord | null>;
  /** Locks the conversation row so sequence numbers stay consecutive. */
  findConversationByIdForUpdate(
    tx: Tx,
    id: string,
  ): Promise<ConversationRecord | null>;
  findConversationByTripPair(
    tx: Tx,
    tripId: string,
    driverId: string,
    riderId: string,
  ): Promise<ConversationRecord | null>;
  insertConversation(
    tx: Tx,
    input: {
      tripId: string;
      driverId: string;
      riderId: string;
      readOnly?: boolean;
      createdAt: Date;
      updatedAt: Date;
    },
  ): Promise<ConversationRecord>;
  listConversationsForUser(tx: Tx, userId: string): Promise<ConversationRecord[]>;
  listAllConversations(tx: Tx): Promise<ConversationRecord[]>;
  setConversationReadOnly(
    tx: Tx,
    id: string,
    readOnly: boolean,
  ): Promise<void>;
  setReadOnlyForUser(tx: Tx, userId: string, readOnly: boolean): Promise<void>;
  setReadOnlyForPair(
    tx: Tx,
    userIdA: string,
    userIdB: string,
    readOnly: boolean,
  ): Promise<void>;
  setReadOnlyForTripRider(
    tx: Tx,
    tripId: string,
    riderId: string,
    readOnly: boolean,
  ): Promise<void>;
  touchConversation(tx: Tx, id: string, at: Date): Promise<void>;
  deleteConversation(tx: Tx, id: string): Promise<void>;

  getLastSequenceNumber(tx: Tx, conversationId: string): Promise<number>;
  findMessageByClientMessageId(
    tx: Tx,
    conversationId: string,
    senderId: string,
    clientMessageId: string,
  ): Promise<MessageRecord | null>;
  insertMessage(
    tx: Tx,
    input: {
      conversationId: string;
      senderId: string;
      sequenceNumber: number;
      clientMessageId: string;
      body: string;
      createdAt: Date;
    },
  ): Promise<MessageRecord>;
  listMessagesAfter(
    tx: Tx,
    conversationId: string,
    afterSeq: number,
  ): Promise<MessageRecord[]>;
  getLastMessageAt(tx: Tx, conversationId: string): Promise<Date | null>;
}

export function createInMemoryChatRepository(): ChatRepository<unknown> & {
  state: { conversations: Map<string, ConversationRecord>; messages: Map<string, MessageRecord> };
} {
  const conversations = new Map<string, ConversationRecord>();
  const messages = new Map<string, MessageRecord>();
  const cloneConversation = (row: ConversationRecord): ConversationRecord => ({
    ...row,
  });
  const cloneMessage = (row: MessageRecord): MessageRecord => ({ ...row });

  return {
    state: { conversations, messages },

    async findConversationById(_tx, id) {
      const row = conversations.get(id);
      return row ? cloneConversation(row) : null;
    },
    async findConversationByIdForUpdate(_tx, id) {
      const row = conversations.get(id);
      return row ? cloneConversation(row) : null;
    },
    async findConversationByTripPair(_tx, tripId, driverId, riderId) {
      for (const row of conversations.values()) {
        if (
          row.tripId === tripId &&
          row.driverId === driverId &&
          row.riderId === riderId
        ) {
          return cloneConversation(row);
        }
      }
      return null;
    },
    async insertConversation(_tx, input) {
      const row: ConversationRecord = {
        id: randomUUID(),
        tripId: input.tripId,
        driverId: input.driverId,
        riderId: input.riderId,
        readOnly: input.readOnly ?? false,
        createdAt: input.createdAt,
        updatedAt: input.updatedAt,
      };
      conversations.set(row.id, row);
      return cloneConversation(row);
    },
    async listConversationsForUser(_tx, userId) {
      return [...conversations.values()]
        .filter((row) => row.driverId === userId || row.riderId === userId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map(cloneConversation);
    },
    async listAllConversations(_tx) {
      return [...conversations.values()].map(cloneConversation);
    },
    async setConversationReadOnly(_tx, id, readOnly) {
      const row = conversations.get(id);
      if (!row || row.readOnly === readOnly) return;
      conversations.set(id, { ...row, readOnly });
    },
    async setReadOnlyForUser(_tx, userId, readOnly) {
      for (const [id, row] of conversations.entries()) {
        if (
          (row.driverId === userId || row.riderId === userId) &&
          row.readOnly !== readOnly
        ) {
          conversations.set(id, { ...row, readOnly });
        }
      }
    },
    async setReadOnlyForPair(_tx, userIdA, userIdB, readOnly) {
      for (const [id, row] of conversations.entries()) {
        const pairMatches =
          (row.driverId === userIdA && row.riderId === userIdB) ||
          (row.driverId === userIdB && row.riderId === userIdA);
        if (pairMatches && row.readOnly !== readOnly) {
          conversations.set(id, { ...row, readOnly });
        }
      }
    },
    async setReadOnlyForTripRider(_tx, tripId, riderId, readOnly) {
      for (const [id, row] of conversations.entries()) {
        if (
          row.tripId === tripId &&
          row.riderId === riderId &&
          row.readOnly !== readOnly
        ) {
          conversations.set(id, { ...row, readOnly });
        }
      }
    },
    async touchConversation(_tx, id, at) {
      const row = conversations.get(id);
      if (!row) return;
      conversations.set(id, { ...row, updatedAt: at });
    },
    async deleteConversation(_tx, id) {
      conversations.delete(id);
      for (const [messageId, message] of messages.entries()) {
        if (message.conversationId === id) messages.delete(messageId);
      }
    },

    async getLastSequenceNumber(_tx, conversationId) {
      let max = 0;
      for (const row of messages.values()) {
        if (
          row.conversationId === conversationId &&
          row.sequenceNumber > max
        ) {
          max = row.sequenceNumber;
        }
      }
      return max;
    },
    async findMessageByClientMessageId(
      _tx,
      conversationId,
      senderId,
      clientMessageId,
    ) {
      for (const row of messages.values()) {
        if (
          row.conversationId === conversationId &&
          row.senderId === senderId &&
          row.clientMessageId === clientMessageId
        ) {
          return cloneMessage(row);
        }
      }
      return null;
    },
    async insertMessage(_tx, input) {
      const row: MessageRecord = {
        id: randomUUID(),
        conversationId: input.conversationId,
        senderId: input.senderId,
        sequenceNumber: input.sequenceNumber,
        clientMessageId: input.clientMessageId,
        body: input.body,
        createdAt: input.createdAt,
      };
      messages.set(row.id, row);
      return cloneMessage(row);
    },
    async listMessagesAfter(_tx, conversationId, afterSeq) {
      return [...messages.values()]
        .filter(
          (row) =>
            row.conversationId === conversationId &&
            row.sequenceNumber > afterSeq,
        )
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
        .map(cloneMessage);
    },
    async getLastMessageAt(_tx, conversationId) {
      let latest: Date | null = null;
      for (const row of messages.values()) {
        if (row.conversationId !== conversationId) continue;
        if (!latest || row.createdAt.getTime() > latest.getTime()) {
          latest = row.createdAt;
        }
      }
      return latest;
    },
  };
}
