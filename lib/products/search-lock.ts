import { normalizeQuery } from "./cache";

export const DEFAULT_LOCK_TTL = 60000;

export interface SearchLock {
  key: string;
  ownerToken: string;
  expiresAt: number;
}

export function createSearchLockKey(
  query: string,
  provider: string = "serpapi"
): string {
  return `search:${provider}:in:v1:${normalizeQuery(query)}`;
}

export async function acquireSearchLock(
  db: D1Database,
  key: string,
  ttlMs: number = DEFAULT_LOCK_TTL
): Promise<SearchLock | null> {
  if (!key || !Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
    throw new Error("Invalid search lock configuration.");
  }

  const now = Date.now();
  const expiresAt = now + ttlMs;
  const ownerToken = crypto.randomUUID();

  const row = await db.prepare(
    `INSERT INTO search_locks (
      lock_key,
      owner_token,
      created_at,
      expires_at
    )
    VALUES (?, ?, ?, ?)
    ON CONFLICT(lock_key) DO UPDATE SET
      owner_token = excluded.owner_token,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at
    WHERE search_locks.expires_at <= ?
    RETURNING owner_token, expires_at`
  )
    .bind(key, ownerToken, now, expiresAt, now)
    .first<{
      owner_token: string;
      expires_at: number;
    }>();

  if (!row || row.owner_token !== ownerToken) {
    return null;
  }

  return {
    key,
    ownerToken,
    expiresAt: row.expires_at,
  };
}

export async function releaseSearchLock(
  db: D1Database,
  lock: SearchLock
): Promise<boolean> {
  const result = await db.prepare(
    `DELETE FROM search_locks
     WHERE lock_key = ?
     AND owner_token = ?`
  )
    .bind(lock.key, lock.ownerToken)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function isSearchLocked(
  db: D1Database,
  key: string
): Promise<boolean> {
  const row = await db.prepare(
    `SELECT lock_key
     FROM search_locks
     WHERE lock_key = ?
     AND expires_at > ?`
  )
    .bind(key, Date.now())
    .first();

  return row !== null;
}

export async function clearExpiredSearchLocks(
  db: D1Database
): Promise<void> {
  await db.prepare(
    "DELETE FROM search_locks WHERE expires_at <= ?"
  )
    .bind(Date.now())
    .run();
}
