import type { ProductDetailsResponse } from "./types";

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
  const key = await createDetailsCacheKey(token, provider);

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
    const details = JSON.parse(row.response_json);

    if (
      details.success !== true ||
      typeof details.title !== "string" ||
      !Array.isArray(details.images) ||
      !Array.isArray(details.sellers)
    ) {
      return null;
    }

    return details as ProductDetailsResponse;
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
    !details.success ||
    !details.sellers.length ||
    !Number.isFinite(ttl) ||
    ttl <= 0
  ) {
    return;
  }

  const key = await createDetailsCacheKey(token, provider);
  const now = Date.now();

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
      JSON.stringify(details),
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
