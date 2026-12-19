import {
  acquireSearchLock,
  releaseSearchLock,
  type SearchLock
} from "./search-lock";

export const GLOBAL_API_LOCK_KEY = "global:serpapi:requests";

export const GLOBAL_API_LOCK_TTL = 60000;

export async function acquireGlobalApiLock(
  db: D1Database
): Promise<SearchLock | null> {
  return acquireSearchLock(
    db,
    GLOBAL_API_LOCK_KEY,
    GLOBAL_API_LOCK_TTL
  );
}

export async function releaseGlobalApiLock(
  db: D1Database,
  lock: SearchLock
): Promise<boolean> {
  if (lock.key !== GLOBAL_API_LOCK_KEY) {
    return false;
  }

  return releaseSearchLock(db, lock);
}
