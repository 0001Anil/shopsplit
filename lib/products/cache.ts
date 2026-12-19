import { validateCachedProducts } from "./product-validation";

import type { Product } from "./types";

const DEFAULT_CACHE_TTL = 60 * 60 * 1000;

export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

export function createCacheKey(
  query: string,
  provider: string
): string {
  return `${provider}:in:v1:${normalizeQuery(query)}`;
}

export async function getCachedProducts(
  db: D1Database,
  query: string,
  provider: string
): Promise<Product[] | null> {
  const cacheKey = createCacheKey(query, provider);

  const row = await db
    .prepare(
      `SELECT response_json
       FROM search_cache
       WHERE cache_key = ?
       AND expires_at > ?`
    )
    .bind(cacheKey, Date.now())
    .first<{ response_json: string }>();

  if (!row) return null;

  try {
    const products = JSON.parse(row.response_json);

    return validateCachedProducts(products);
  } catch {
    return null;
  }
}

export async function saveCachedProducts(
  db: D1Database,
  query: string,
  provider: string,
  products: Product[],
  ttl: number = DEFAULT_CACHE_TTL
): Promise<void> {
  const validatedProducts = validateCachedProducts(products);

  if (!validatedProducts || ttl <= 0) return;

  const now = Date.now();
  const cacheKey = createCacheKey(query, provider);

  await db
    .prepare(
      `INSERT INTO search_cache (
        cache_key,
        query,
        provider,
        response_json,
        created_at,
        expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        response_json = excluded.response_json,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at`
    )
    .bind(
      cacheKey,
      normalizeQuery(query),
      provider,
      JSON.stringify(validatedProducts),
      now,
      now + ttl
    )
    .run();
}

export async function clearExpiredCache(
  db: D1Database
): Promise<void> {
  await db
    .prepare(
      "DELETE FROM search_cache WHERE expires_at <= ?"
    )
    .bind(Date.now())
    .run();
}
