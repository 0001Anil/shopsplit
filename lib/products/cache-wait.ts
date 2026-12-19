import type { Product } from "./types";
import { getCachedProducts } from "./cache";
import {
  createSearchLockKey,
  isSearchLocked
} from "./search-lock";

export const CACHE_WAIT_SETTINGS = {
  timeoutMs: 20000,
  intervalMs: 1000
};

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function waitForCachedProducts(
  db: D1Database,
  query: string,
  provider: string = "serpapi",
  timeoutMs: number = CACHE_WAIT_SETTINGS.timeoutMs,
  intervalMs: number = CACHE_WAIT_SETTINGS.intervalMs
): Promise<Product[] | null> {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    !Number.isSafeInteger(intervalMs) ||
    timeoutMs <= 0 ||
    intervalMs <= 0
  ) {
    throw new Error("Invalid cache waiting configuration.");
  }

  const deadline = Date.now() + timeoutMs;
  const lockKey = createSearchLockKey(query, provider);

  while (true) {
    const cached = await getCachedProducts(
      db,
      query,
      provider
    );

    if (cached && cached.length > 0) {
      return cached;
    }

    const locked = await isSearchLocked(db, lockKey);

    if (!locked) {
      const finalCache = await getCachedProducts(
        db,
        query,
        provider
      );

      return finalCache && finalCache.length > 0
        ? finalCache
        : null;
    }

    const remaining = deadline - Date.now();

    if (remaining <= 0) {
      return null;
    }

    await sleep(Math.min(intervalMs, remaining));
  }
}
