import type { ProductDetailsResponse } from "./types";

import {
  validateCachedProductDetails
} from "./details-validation";

const DEFAULT_TTL = 60 * 60 * 1000;

export async function createDetailsCacheKey(
  token: string,
  provider: string = "serpapi"
): Promise<string> {

  const bytes = new TextEncoder().encode(token);

  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  const hash = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  return `${provider}:details:in:v1:${hash}`;
}

export async function getCachedProductDetails(
  db: D1Database,
  token: string,
  provider: string = "serpapi"
): Promise<ProductDetailsResponse | null> {

  const key = await createDetailsCacheKey(
    token,
    provider
  );

  const row = await db.prepare(`
    SELECT response_json
    FROM product_details_cache
    WHERE cache_key = ?
      AND expires_at > ?
  `)
    .bind(key, Date.now())
    .first<{ response_json: string }>();

  if (!row) return null;

  try {
    const details: unknown = JSON.parse(
      row.response_json
    );

    return validateCachedProductDetails(details);

  } catch {
    return null;
  }
}

export async function saveCachedProductDetails(
  db: D1Database,
  token: string,
  details: ProductDetailsResponse,
  provider: string = "serpapi",
  ttl: number = DEFAULT_TTL
): Promise<void> {

  if (
    !Number.isSafeInteger(ttl) ||
    ttl <= 0
  ) {
    return;
  }

  const validatedDetails =
    validateCachedProductDetails(details);

  if (!validatedDetails) {
    return;
  }

  const key = await createDetailsCacheKey(
    token,
    provider
  );

  const now = Date.now();

  if (!Number.isSafeInteger(now + ttl)) {
    return;
  }

  await db.prepare(`
    INSERT INTO product_details_cache (
      cache_key,
      provider,
      response_json,
      created_at,
      expires_at
    )
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      response_json = excluded.response_json,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at
  `)
    .bind(
      key,
      provider,
      JSON.stringify(validatedDetails),
      now,
      now + ttl
    )
    .run();
}

export async function clearExpiredProductDetails(
  db: D1Database
): Promise<void> {

  await db.prepare(`
    DELETE FROM product_details_cache
    WHERE expires_at <= ?
  `)
    .bind(Date.now())
    .run();
}
