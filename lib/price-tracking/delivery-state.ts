import type { getCachedProducts } from "../products/cache";
import type { ClaimedAlert } from "./delivery-queue";
import { DELIVERY_LIMITS } from "./delivery-queue";
import type {
  EmailPayload,
  EmailDeliveryResult
} from "./email-transport";

type Database = Parameters<typeof getCachedProducts>[0];

export async function beginDeliveryAttempt(
  db: Database,
  alert: ClaimedAlert,
  payload: EmailPayload
): Promise<boolean> {

  const now = Date.now();
  const serialized = JSON.stringify(payload);

  if (serialized.length > 20000) {
    throw new Error("Email payload exceeds limit.");
  }

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      attempts = attempts + 1,
      first_attempt_at = COALESCE(first_attempt_at, ?),
      delivery_payload = COALESCE(delivery_payload, ?),
      processing_started_at = ?
    WHERE id = ?
      AND processing_token = ?
      AND status = 'processing'
      AND processing_started_at > ?
      AND processing_started_at <= ?
      AND attempts = ?
      AND attempts < ?
      AND created_at >= ?
      AND created_at <= ?
      AND (
        first_attempt_at IS NULL
        OR first_attempt_at > ?
      )
      AND (
        delivery_payload IS NULL
        OR delivery_payload = ?
      )
      AND EXISTS (
        SELECT 1
        FROM price_watches w
        INNER JOIN users u
          ON u.id = w.user_id
        INNER JOIN price_observations o
          ON o.id = price_alerts.observation_id
        WHERE w.id = price_alerts.watch_id
          AND w.active = 1
          AND w.notifications_enabled = 1
          AND u.email_verified = 1
          AND u.email = ?
          AND w.currency = 'INR'
          AND o.currency = w.currency
          AND o.product_id = w.product_id
          AND o.retailer = w.retailer
          AND o.source IN ('serpapi', 'serper')
          AND o.price = price_alerts.observed_price
          AND w.target_price = price_alerts.target_price
          AND o.price <= w.target_price
          AND o.observed_at >= w.updated_at
          AND o.observed_at >= ?
          AND o.observed_at <= ?
          AND NOT EXISTS (
            SELECT 1
            FROM price_observations newer
            WHERE newer.product_id = o.product_id
              AND newer.retailer = o.retailer
              AND newer.currency = o.currency
              AND newer.source IN ('serpapi', 'serper')
              AND newer.observed_at > o.observed_at
              AND newer.observed_at <= ?
          )
          AND NOT EXISTS (
            SELECT 1
            FROM price_alerts previous
            WHERE previous.watch_id = w.id
              AND previous.id != price_alerts.id
              AND previous.status = 'sent'
              AND previous.sent_at > ?
          )
      )
  `).bind(
    now,
    serialized,
    now,
    alert.id,
    alert.processing_token,
    now - DELIVERY_LIMITS.leaseMs,
    now,
    alert.attempts,
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now,
    now - DELIVERY_LIMITS.maxRetryAgeMs,
    serialized,
    payload.to[0],
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now,
    now,
    now - 86400000
  ).run();

  return (result.meta.changes ?? 0) === 1;
}

export async function cancelClaimedDelivery(
  db: Database,
  alert: ClaimedAlert
): Promise<boolean> {

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      status = CASE
        WHEN attempts = 0 THEN 'cancelled'
        ELSE 'failed'
      END,
      processing_token = NULL,
      processing_started_at = NULL,
      delivery_payload = NULL,
      last_error = 'delivery_no_longer_eligible'
    WHERE id = ?
      AND processing_token = ?
      AND status = 'processing'
  `).bind(
    alert.id,
    alert.processing_token
  ).run();

  return (result.meta.changes ?? 0) === 1;
}

export async function completeDeliveryAttempt(
  db: Database,
  alert: ClaimedAlert,
  delivery: EmailDeliveryResult
): Promise<boolean> {

  const now = Date.now();

  if (delivery.success === true) {
    const result = await db.prepare(`
      UPDATE price_alerts
      SET
        status = 'sent',
        sent_at = ?,
        provider_message_id = ?,
        processing_token = NULL,
        processing_started_at = NULL,
        delivery_payload = NULL,
        last_error = NULL,
        next_attempt_at = 0
      WHERE id = ?
        AND processing_token = ?
        AND status = 'processing'
        AND attempts = ?
    `).bind(
      now,
      delivery.messageId,
      alert.id,
      alert.processing_token,
      alert.attempts + 1
    ).run();

    return (result.meta.changes ?? 0) === 1;
  }

  const attemptNumber = alert.attempts + 1;

  const backoff = attemptNumber === 1
    ? 300000
    : 900000;

  const providerDelay =
    typeof delivery.retryAfterMs === "number" &&
    Number.isFinite(delivery.retryAfterMs) &&
    delivery.retryAfterMs > 0
      ? delivery.retryAfterMs
      : 0;

  const nextAttemptAt =
    now + Math.max(backoff, providerDelay);

  const retryDeadline = Math.min(
    alert.created_at +
      DELIVERY_LIMITS.maxObservationAgeMs,
    (alert.first_attempt_at ?? now) +
      DELIVERY_LIMITS.maxRetryAgeMs
  );

  const shouldRetry =
    delivery.retryable &&
    attemptNumber < DELIVERY_LIMITS.maxAttempts &&
    Number.isSafeInteger(nextAttemptAt) &&
    nextAttemptAt < retryDeadline;

  const errorCode =
    /^[a-z0-9_]{1,100}$/.test(delivery.error)
      ? delivery.error
      : "email_delivery_failure";

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      status = ?,
      next_attempt_at = ?,
      last_error = ?,
      processing_token = NULL,
      processing_started_at = NULL,
      delivery_payload = CASE
        WHEN ? = 1 THEN delivery_payload
        ELSE NULL
      END
    WHERE id = ?
      AND processing_token = ?
      AND status = 'processing'
      AND attempts = ?
  `).bind(
    shouldRetry ? "pending" : "failed",
    shouldRetry ? nextAttemptAt : 0,
    errorCode,
    shouldRetry ? 1 : 0,
    alert.id,
    alert.processing_token,
    attemptNumber
  ).run();

  return (result.meta.changes ?? 0) === 1;
}

export async function deferClaimedDelivery(
  db: Database,
  alert: ClaimedAlert,
  reason: "quota_blocked" | "verification_unavailable"
): Promise<boolean> {

  const now = Date.now();

  const delay = reason === "quota_blocked"
    ? 3600000
    : 300000;

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      status = 'pending',
      processing_token = NULL,
      processing_started_at = NULL,
      next_attempt_at = ?,
      last_error = ?
    WHERE id = ?
      AND processing_token = ?
      AND status = 'processing'
      AND attempts = ?
  `).bind(
    now + delay,
    reason,
    alert.id,
    alert.processing_token,
    alert.attempts
  ).run();

  return (result.meta.changes ?? 0) === 1;
}
