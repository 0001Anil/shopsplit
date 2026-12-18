import { getCloudflareContext } from "@opennextjs/cloudflare";

const ATTEMPT_WINDOW = 15 * 60;
const MAX_ATTEMPTS = 5;

export async function checkLoginLimit(
  email: string,
  request: Request
) {
  const { env } = await getCloudflareContext({
    async: true,
  });

  const ip =
    request.headers.get("CF-Connecting-IP") || "local";

  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email + "|" + ip)
  );

  const attemptKey = Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  const now = Math.floor(Date.now() / 1000);

  const attempt = await env.DB.prepare(`
    INSERT INTO login_attempts (
      attempt_key,
      attempts,
      window_started_at,
      blocked_until
    )
    VALUES (?, 1, ?, 0)
    ON CONFLICT(attempt_key) DO UPDATE SET
      attempts = CASE
        WHEN window_started_at <= ? THEN 1
        ELSE MIN(attempts + 1, 6)
      END,
      window_started_at = CASE
        WHEN window_started_at <= ? THEN excluded.window_started_at
        ELSE window_started_at
      END,
      blocked_until = CASE
        WHEN window_started_at <= ? THEN 0
        WHEN attempts >= ? THEN window_started_at + ?
        ELSE blocked_until
      END
    RETURNING attempts, blocked_until
  `)
    .bind(
      attemptKey,
      now,
      now - ATTEMPT_WINDOW,
      now - ATTEMPT_WINDOW,
      now - ATTEMPT_WINDOW,
      MAX_ATTEMPTS,
      ATTEMPT_WINDOW
    )
    .first<{
      attempts: number;
      blocked_until: number;
    }>();

  if (!attempt) {
    throw new Error("Rate limit check failed.");
  }

  return {
    allowed:
      attempt.attempts <= MAX_ATTEMPTS &&
      attempt.blocked_until <= now,
    attemptKey,
    retryAfter: Math.max(0, attempt.blocked_until - now),
  };
}

export async function clearLoginAttempts(
  attemptKey: string
) {
  const { env } = await getCloudflareContext({
    async: true,
  });

  await env.DB.prepare(`
    DELETE FROM login_attempts
    WHERE attempt_key = ?
  `)
    .bind(attemptKey)
    .run();
}
