import { randomUUID } from "node:crypto";

export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  read: boolean;
  createdAt: Date;
}

export interface NotificationRepository<Tx = unknown> {
  insertNotification(
    tx: Tx,
    input: {
      userId: string;
      type: string;
      title: string;
      body?: string | null;
      createdAt: Date;
    },
  ): Promise<NotificationRecord>;
  findById(tx: Tx, id: string): Promise<NotificationRecord | null>;
  listByUser(tx: Tx, userId: string, limit?: number): Promise<NotificationRecord[]>;
  countUnreadByUser(tx: Tx, userId: string): Promise<number>;
  /** Marks read only when the notification belongs to the user. */
  markReadForUser(tx: Tx, id: string, userId: string): Promise<boolean>;
  deleteByUser(tx: Tx, userId: string): Promise<number>;
}

export function createInMemoryNotificationRepository(): NotificationRepository<unknown> & {
  state: Map<string, NotificationRecord>;
} {
  const state = new Map<string, NotificationRecord>();
  const clone = (row: NotificationRecord): NotificationRecord => ({ ...row });

  return {
    state,

    async insertNotification(_tx, input) {
      const record: NotificationRecord = {
        id: randomUUID(),
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        read: false,
        createdAt: input.createdAt,
      };
      state.set(record.id, record);
      return clone(record);
    },
    async findById(_tx, id) {
      const row = state.get(id);
      return row ? clone(row) : null;
    },
    async listByUser(_tx, userId, limit = 100) {
      return [...state.values()]
        .filter((row) => row.userId === userId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit)
        .map(clone);
    },
    async countUnreadByUser(_tx, userId) {
      let count = 0;
      for (const row of state.values()) {
        if (row.userId === userId && !row.read) count += 1;
      }
      return count;
    },
    async markReadForUser(_tx, id, userId) {
      const row = state.get(id);
      if (!row || row.userId !== userId) return false;
      if (!row.read) state.set(id, { ...row, read: true });
      return true;
    },
    async deleteByUser(_tx, userId) {
      let count = 0;
      for (const [id, row] of state.entries()) {
        if (row.userId === userId) {
          state.delete(id);
          count += 1;
        }
      }
      return count;
    },
  };
}
