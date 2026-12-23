import { eq } from "drizzle-orm";
import { systemClock, type Clock } from "./clock";
import { setting } from "./db/schema";

export interface SettingStore<Tx = unknown> {
  read<T = unknown>(tx: Tx, key: string): Promise<T | null>;
  write<T = unknown>(tx: Tx, key: string, value: T): Promise<void>;
}

export interface DrizzleSettingClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  select: (...args: any[]) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  insert: (...args: any[]) => any;
}

export function createInMemorySettingStore(): SettingStore<unknown> {
  const values = new Map<string, unknown>();
  return {
    async read<T>(_tx: unknown, key: string): Promise<T | null> {
      return values.has(key) ? (values.get(key) as T) : null;
    },
    async write<T>(_tx: unknown, key: string, value: T): Promise<void> {
      values.set(key, value);
    },
  };
}

export function createDrizzleSettingStore<Tx = unknown>(
  db: DrizzleSettingClient,
  clock: Clock = systemClock,
): SettingStore<Tx> {
  return {
    async read<T>(tx: Tx, key: string): Promise<T | null> {
      const runner = (tx as unknown as DrizzleSettingClient | undefined) ?? db;
      const rows = (await runner
        .select()
        .from(setting)
        .where(eq(setting.key, key))
        .limit(1)) as Array<{ value: unknown }>;
      return rows[0] ? (rows[0].value as T) : null;
    },
    async write<T>(tx: Tx, key: string, value: T): Promise<void> {
      const runner = (tx as unknown as DrizzleSettingClient | undefined) ?? db;
      const now = clock.now();
      await runner
        .insert(setting)
        .values({ key, value, updatedAt: now })
        .onConflictDoUpdate({
          target: setting.key,
          set: { value, updatedAt: now },
        });
    },
  };
}
