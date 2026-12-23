import { and, asc, desc, eq, gt, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { conversation, message } from "./schema";
import type {
  ChatRepository,
  ConversationRecord,
  MessageRecord,
} from "./repository";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleChatRepository<Tx = unknown>(
  db: DrizzleRunner,
): ChatRepository<Tx> {
  return {
    async findConversationById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(conversation)
        .where(eq(conversation.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as ConversationRecord) : null;
    },

    async findConversationByIdForUpdate(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(conversation)
        .where(eq(conversation.id, id))
        .for("update")
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as ConversationRecord) : null;
    },

    async findConversationByTripPair(tx, tripId, driverId, riderId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(conversation)
        .where(
          and(
            eq(conversation.tripId, tripId),
            eq(conversation.driverId, driverId),
            eq(conversation.riderId, riderId),
          ),
        )
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as ConversationRecord) : null;
    },

    async insertConversation(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(conversation)
        .values({
          tripId: input.tripId,
          driverId: input.driverId,
          riderId: input.riderId,
          readOnly: input.readOnly ?? false,
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
        })
        .returning();
      return { ...rows[0]! } as ConversationRecord;
    },

    async listConversationsForUser(tx, userId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(conversation)
        .where(
          or(
            eq(conversation.driverId, userId),
            eq(conversation.riderId, userId),
          ),
        )
        .orderBy(desc(conversation.updatedAt));
      return rows.map((row) => ({ ...row }) as ConversationRecord);
    },

    async listAllConversations(tx) {
      const rows = await asRunner(db, tx).select().from(conversation);
      return rows.map((row) => ({ ...row }) as ConversationRecord);
    },

    async setConversationReadOnly(tx, id, readOnly) {
      await asRunner(db, tx)
        .update(conversation)
        .set({ readOnly })
        .where(eq(conversation.id, id));
    },

    async setReadOnlyForUser(tx, userId, readOnly) {
      await asRunner(db, tx)
        .update(conversation)
        .set({ readOnly })
        .where(
          or(
            eq(conversation.driverId, userId),
            eq(conversation.riderId, userId),
          ),
        );
    },

    async setReadOnlyForPair(tx, userIdA, userIdB, readOnly) {
      await asRunner(db, tx)
        .update(conversation)
        .set({ readOnly })
        .where(
          or(
            and(
              eq(conversation.driverId, userIdA),
              eq(conversation.riderId, userIdB),
            ),
            and(
              eq(conversation.driverId, userIdB),
              eq(conversation.riderId, userIdA),
            ),
          ),
        );
    },

    async setReadOnlyForTripRider(tx, tripId, riderId, readOnly) {
      await asRunner(db, tx)
        .update(conversation)
        .set({ readOnly })
        .where(
          and(
            eq(conversation.tripId, tripId),
            eq(conversation.riderId, riderId),
          ),
        );
    },

    async touchConversation(tx, id, at) {
      await asRunner(db, tx)
        .update(conversation)
        .set({ updatedAt: at })
        .where(eq(conversation.id, id));
    },

    async deleteConversation(tx, id) {
      await asRunner(db, tx).delete(conversation).where(eq(conversation.id, id));
    },

    async getLastSequenceNumber(tx, conversationId) {
      const rows = await asRunner(db, tx)
        .select({
          max: sql<number>`coalesce(max(${message.sequenceNumber}), 0)::int`,
        })
        .from(message)
        .where(eq(message.conversationId, conversationId));
      return rows[0]?.max ?? 0;
    },

    async findMessageByClientMessageId(
      tx,
      conversationId,
      senderId,
      clientMessageId,
    ) {
      const rows = await asRunner(db, tx)
        .select()
        .from(message)
        .where(
          and(
            eq(message.conversationId, conversationId),
            eq(message.senderId, senderId),
            eq(message.clientMessageId, clientMessageId),
          ),
        )
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as MessageRecord) : null;
    },

    async insertMessage(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(message)
        .values({
          conversationId: input.conversationId,
          senderId: input.senderId,
          sequenceNumber: input.sequenceNumber,
          clientMessageId: input.clientMessageId,
          body: input.body,
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! } as MessageRecord;
    },

    async listMessagesAfter(tx, conversationId, afterSeq) {
      const rows = await asRunner(db, tx)
        .select()
        .from(message)
        .where(
          and(
            eq(message.conversationId, conversationId),
            gt(message.sequenceNumber, afterSeq),
          ),
        )
        .orderBy(asc(message.sequenceNumber));
      return rows.map((row) => ({ ...row }) as MessageRecord);
    },

    async getLastMessageAt(tx, conversationId) {
      const rows = await asRunner(db, tx)
        .select({ createdAt: message.createdAt })
        .from(message)
        .where(eq(message.conversationId, conversationId))
        .orderBy(desc(message.createdAt))
        .limit(1);
      return rows[0]?.createdAt ?? null;
    },
  };
}
