import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { TransactionManager } from "@smiu/platform";

export type DrizzleDb = NodePgDatabase<Record<string, never>>;
export type DrizzleTx = Parameters<Parameters<DrizzleDb["transaction"]>[0]>[0];

export interface DatabaseConnection {
  pool: Pool;
  db: DrizzleDb;
  transactionManager: TransactionManager<DrizzleTx>;
  close(): Promise<void>;
}

export function createDatabaseConnection(
  connectionString: string,
): DatabaseConnection {
  const pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX ?? 20),
  });
  const db = drizzle(pool);
  const transactionManager: TransactionManager<DrizzleTx> = {
    async transaction(work) {
      return db.transaction(async (tx) => work(tx));
    },
  };

  return {
    pool,
    db,
    transactionManager,
    async close() {
      await pool.end();
    },
  };
}
