import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { config } from "./config";

if (!config.databaseUrl) {
  // Не роняем процесс на этапе импорта: понятная ошибка появится при старте.
  console.error("DATABASE_URL не задан — API не сможет подключиться к базе данных.");
}

const sslDisabled = config.databaseSsl === "disable";
const ssl = sslDisabled ? undefined : { rejectUnauthorized: false };

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
  console.error("Неожиданная ошибка пула PostgreSQL:", err);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; rowCount: number }> {
  const result = await pool.query<T>(text, params);
  return { rows: result.rows, rowCount: result.rowCount ?? 0 };
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Исходная ошибка важнее ошибки отката.
    }
    throw err;
  } finally {
    client.release();
  }
}
