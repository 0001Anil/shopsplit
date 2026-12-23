import type { getCachedProducts } from "../products/cache";

type Database = Parameters<typeof getCachedProducts>[0];

export const DELIVERY_LIMITS = {
  maxAttempts: 3,
  leaseMs: 120000,
  maxBatchSize: 10,
  maxObservationAgeMs: 86400000,
  maxRetryAgeMs: 82800000
} as const;

export type ClaimedAlert = {
  id: string;
  watch_id: string;
  observation_id: string;
  observed_price: number;
  target_price: number;
  attempts: number;
  created_at: number;
  processing_token: string;
  processing_started_at: number;
  first_attempt_at: number | null;
  delivery_payload: string | null;
};

export async function claimNextPriceAlert(
  db: Database
): Promise<ClaimedAlert | null> {

  const now = Date.now();
  const token = crypto.randomUUID();

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      status = 'processing',
      processing_token = ?,
      processing_started_at = ?
    WHERE id = (
      SELECT id
      FROM price_alerts
      WHERE status = 'pending'
        AND next_attempt_at <= ?
        AND attempts < ?
        AND created_at >= ?
        AND created_at <= ?
        AND (
          first_attempt_at IS NULL
          OR first_attempt_at > ?
        )
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    )
    AND status = 'pending'
    RETURNING
      id,
      watch_id,
      observation_id,
      observed_price,
      target_price,
      attempts,
      created_at,
      processing_token,
      processing_started_at,
      first_attempt_at,
      delivery_payload
  `).bind(
    token,
    now,
    now,
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now,
    now - DELIVERY_LIMITS.maxRetryAgeMs
  ).first<ClaimedAlert>();

  return result ?? null;
}

export async function recoverInterruptedDeliveries(
  db: Database
): Promise<number> {

  const now = Date.now();

  const result = await db.prepare(`
    UPDATE price_alerts
    SET
      status = CASE
        WHEN attempts >= ?
          OR created_at < ?
          OR (
            first_attempt_at IS NOT NULL
            AND first_attempt_at <= ?
          )
        THEN 'failed'
        ELSE 'pending'
      END,
      processing_token = NULL,
      processing_started_at = NULL,
      next_attempt_at = ?,
      delivery_payload = CASE
        WHEN attempts >= ?
          OR created_at < ?
          OR (
            first_attempt_at IS NOT NULL
            AND first_attempt_at <= ?
          )
        THEN NULL
        ELSE delivery_payload
      END,
      last_error = 'processing_lease_expired'
    WHERE status = 'processing'
      AND (
        processing_started_at IS NULL
        OR processing_started_at <= ?
      )
  `).bind(
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now - DELIVERY_LIMITS.maxRetryAgeMs,
    now,
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now - DELIVERY_LIMITS.maxRetryAgeMs,
    now - DELIVERY_LIMITS.leaseMs
  ).run();

  return result.meta.changes ?? 0;
}

export async function expirePendingDeliveries(
  db: Database
): Promise<number> {

  const now = Date.now();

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
      last_error = 'delivery_window_expired'
    WHERE status = 'pending'
      AND (
        attempts >= ?
        OR created_at < ?
        OR (
          first_attempt_at IS NOT NULL
          AND first_attempt_at <= ?
        )
      )
  `).bind(
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now - DELIVERY_LIMITS.maxRetryAgeMs
  ).run();

  return result.meta.changes ?? 0;
}