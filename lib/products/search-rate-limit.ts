export const SEARCH_LIMITS = {
  requestsPerMinute: 10,
  freshRequestsPerHour: 5,
  globalRequestsPerDay: 10,
  minuteMs: 60 * 1000,
  hourMs: 60 * 60 * 1000,
  dayMs: 24 * 60 * 60 * 1000,
};

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfter: number;
}

export async function checkRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  if (
    !key ||
    !Number.isSafeInteger(limit) ||
    limit <= 0 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs <= 0
  ) {
    throw new Error("Invalid rate limit configuration.");
  }

  const now = Date.now();
  const expiresAt = now + windowMs;

  const row = await db
    .prepare(
      `INSERT INTO search_rate_limits (
        rate_key,
        request_count,
        window_started_at,
        expires_at
      )
      VALUES (?, 1, ?, ?)
      ON CONFLICT(rate_key) DO UPDATE SET
        request_count = CASE
          WHEN expires_at <= ? THEN 1
          ELSE request_count + 1
        END,
        window_started_at = CASE
          WHEN expires_at <= ? THEN excluded.window_started_at
          ELSE window_started_at
        END,
        expires_at = CASE
          WHEN expires_at <= ? THEN excluded.expires_at
          ELSE expires_at
        END
      WHERE expires_at <= ?
         OR request_count < ?
      RETURNING request_count, expires_at`
    )
    .bind(
      key,
      now,
      expiresAt,
      now,
      now,
      now,
      now,
      limit
    )
    .first<{
      request_count: number;
      expires_at: number;
    }>();

  if (!row) {
    const existing = await db
      .prepare(
        `SELECT expires_at
         FROM search_rate_limits
         WHERE rate_key = ?`
      )
      .bind(key)
      .first<{ expires_at: number }>();

    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfter: Math.max(
        1,
        Math.ceil(
          ((existing?.expires_at ?? expiresAt) - now) / 1000
        )
      ),
    };
  }

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - row.request_count),
    retryAfter: 0,
  };
}

export async function clearExpiredRateLimits(
  db: D1Database
): Promise<void> {
  await db
    .prepare(
      "DELETE FROM search_rate_limits WHERE expires_at <= ?"
    )
    .bind(Date.now())
    .run();
}

/**
 * Inspect a rate-limit window without consuming
 * a request allowance.
 *
 * This is a preliminary check only.
 * Final enforcement must use checkRateLimit().
 */
export async function peekRateLimit(
  db: D1Database,
  key: string,
  limit: number
): Promise<RateLimitResult> {

  if (
    !key ||
    !Number.isSafeInteger(limit) ||
    limit <= 0
  ) {
    throw new Error("Invalid rate limit configuration.");
  }

  const now = Date.now();

  const row = await db
    .prepare(
      `SELECT request_count, expires_at
       FROM search_rate_limits
       WHERE rate_key = ?`
    )
    .bind(key)
    .first<{
      request_count: number;
      expires_at: number;
    }>();

  if (!row || row.expires_at <= now) {
    return {
      allowed: true,
      limit,
      remaining: limit,
      retryAfter: 0
    };
  }

  if (
    !Number.isSafeInteger(row.request_count) ||
    row.request_count < 0 ||
    !Number.isSafeInteger(row.expires_at)
  ) {
    throw new Error("Invalid rate limit record.");
  }

  if (row.request_count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfter: Math.max(
        1,
        Math.ceil((row.expires_at - now) / 1000)
      )
    };
  }

  return {
    allowed: true,
    limit,
    remaining: limit - row.request_count,
    retryAfter: 0
  };
}
