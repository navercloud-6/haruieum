import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import type { LimitPort } from '../kernel/ports';

type StoredPool = {
  connectionString: string;
  sslMode: string;
  pool: Pool;
  initialized?: Promise<void>;
  lastLimitPruneHour?: number;
};

const globalPg = globalThis as unknown as {
  tourpassPg?: StoredPool;
  tourpassPgTx?: AsyncLocalStorage<PoolClient>;
};
globalPg.tourpassPgTx ??= new AsyncLocalStorage<PoolClient>();
const txStorage = globalPg.tourpassPgTx;

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    expires BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS journeys (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    data JSONB NOT NULL,
    seq BIGSERIAL NOT NULL
  );
  CREATE INDEX IF NOT EXISTS journeys_owner_seq ON journeys (owner, seq DESC);
  CREATE TABLE IF NOT EXISTS limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    journey TEXT NOT NULL,
    place TEXT NOT NULL,
    image BYTEA NOT NULL,
    UNIQUE (journey, place)
  );
  CREATE INDEX IF NOT EXISTS photos_owner_journey ON photos (owner, journey);
  CREATE TABLE IF NOT EXISTS account_sessions (
    token TEXT PRIMARY KEY,
    owner TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    session TEXT NOT NULL,
    expires BIGINT NOT NULL
  );
`;

async function runTx<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await txStorage.run(client, () => fn(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function getStore(): StoredPool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString)
    throw new Error('DATABASE_URL 환경 변수가 필요합니다.');
  const sslMode = (process.env.DATABASE_SSL || '').trim().toLowerCase();
  const current = globalPg.tourpassPg;
  if (
    current?.connectionString === connectionString &&
    current.sslMode === sslMode
  )
    return current;
  void current?.pool.end().catch(() => {});
  const ssl =
    sslMode === 'require' || sslMode === 'true'
      ? { rejectUnauthorized: true }
      : sslMode === 'no-verify'
        ? { rejectUnauthorized: false }
        : undefined;
  const pool = new Pool({
    connectionString,
    ssl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  globalPg.tourpassPg = { connectionString, sslMode, pool };
  return globalPg.tourpassPg;
}

export async function db(): Promise<Pool> {
  const store = getStore();
  if (!store.initialized) {
    store.initialized = runTx(store.pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(7342019)');
      await client.query(SCHEMA_SQL);
    }).catch((error) => {
      store.initialized = undefined;
      throw error;
    });
  }
  await store.initialized;
  return store.pool;
}

export async function closePool(): Promise<void> {
  const current = globalPg.tourpassPg;
  globalPg.tourpassPg = undefined;
  if (current) await current.pool.end();
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[],
) {
  const active = txStorage.getStore();
  return (active ?? (await db())).query<T>(text, values);
}

export async function transaction<T>(
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const existing = txStorage.getStore();
  if (existing) return operation(existing);
  return runTx(await db(), operation);
}

export const inTransaction = () => Boolean(txStorage.getStore());
export const limits: LimitPort = { consume: consumeLimit };

export async function consumeLimit(key: string, maximum: number) {
  const hour = Math.floor(Date.now() / 3600000);
  const bucket = `${key}:${hour}`;
  const { rows } = await query<{ count: number }>(
    `INSERT INTO limits (key, count)
     VALUES ($1, 1)
     ON CONFLICT (key) DO UPDATE SET count = limits.count + 1
     RETURNING count`,
    [bucket],
  );
  const store = getStore();
  if (store.lastLimitPruneHour !== hour) {
    store.lastLimitPruneHour = hour;
    await query(
      `DELETE FROM limits
       WHERE key ~ ':[0-9]+$'
         AND substring(key from ':([0-9]+)$')::bigint < $1`,
      [hour - 1],
    ).catch(() => {});
  }
  return rows[0].count <= maximum;
}
