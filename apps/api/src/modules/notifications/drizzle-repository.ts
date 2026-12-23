import { and, desc, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { notification } from "./schema";
import type { NotificationRecord, NotificationRepository } from "./repository";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleNotificationRepository<Tx = unknown>(
  db: DrizzleRunner,
): NotificationRepository<Tx> {
  return {
    async insertNotification(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(notification)
        .values({
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          read: false,
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! } as NotificationRecord;
    },

    async findById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(notification)
        .where(eq(notification.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as NotificationRecord) : null;
    },

    async listByUser(tx, userId, limit = 100) {
      const rows = await asRunner(db, tx)
        .select()
        .from(notification)
        .where(eq(notification.userId, userId))
        .orderBy(desc(notification.createdAt))
        .limit(limit);
      return rows.map((row) => ({ ...row }) as NotificationRecord);
    },

    async countUnreadByUser(tx, userId) {
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(notification)
        .where(and(eq(notification.userId, userId), eq(notification.read, false)));
      return rows[0]?.count ?? 0;
    },

    async markReadForUser(tx, id, userId) {
      const rows = await asRunner(db, tx)
        .update(notification)
        .set({ read: true })
        .where(and(eq(notification.id, id), eq(notification.userId, userId)))
        .returning({ id: notification.id });
      return rows.length > 0;
    },

    async deleteByUser(tx, userId) {
      const rows = await asRunner(db, tx)
        .delete(notification)
        .where(eq(notification.userId, userId))
        .returning({ id: notification.id });
      return rows.length;
    },
  };
}
