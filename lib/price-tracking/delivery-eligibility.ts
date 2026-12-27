import type { getCachedProducts } from "../products/cache";
import type { ClaimedAlert } from "./delivery-queue";
import { DELIVERY_LIMITS } from "./delivery-queue";

type Database = Parameters<typeof getCachedProducts>[0];

export type EligibleDelivery = {
  alert_id: string;
  watch_id: string;
  email: string;
  title: string;
  retailer: string;
  observed_price: number;
  target_price: number;
  currency: string;
  observed_at: number;
};

export async function getEligibleDelivery(
  db: Database,
  alert: ClaimedAlert
): Promise<EligibleDelivery | null> {

  const now = Date.now();

  const result = await db.prepare(`
    SELECT
      a.id AS alert_id,
      w.id AS watch_id,
      u.email,
      w.title,
      w.retailer,
      o.price AS observed_price,
      w.target_price,
      w.currency,
      o.observed_at
    FROM price_alerts a
    INNER JOIN price_watches w
      ON w.id = a.watch_id
    INNER JOIN users u
      ON u.id = w.user_id
    INNER JOIN price_observations o
      ON o.id = a.observation_id
    WHERE a.id = ?
      AND a.processing_token = ?
      AND a.status = 'processing'
      AND a.processing_started_at > ?
      AND a.processing_started_at <= ?
      AND a.attempts < ?
      AND a.created_at >= ?
      AND a.created_at <= ?
      AND (
        a.first_attempt_at IS NULL
        OR a.first_attempt_at > ?
      )
      AND w.active = 1
      AND w.notifications_enabled = 1
      AND u.email_verified = 1
      AND length(trim(u.email)) > 0
      AND w.currency = 'INR'
      AND o.currency = w.currency
      AND o.product_id = w.product_id
      AND o.retailer = w.retailer
      AND o.source IN ('serpapi', 'serper')
      AND o.price = a.observed_price
      AND w.target_price = a.target_price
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
          AND previous.id != a.id
          AND previous.status = 'sent'
          AND previous.sent_at > ?
      )
    LIMIT 1
  `).bind(
    alert.id,
    alert.processing_token,
    now - DELIVERY_LIMITS.leaseMs,
    now,
    DELIVERY_LIMITS.maxAttempts,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now,
    now - DELIVERY_LIMITS.maxRetryAgeMs,
    now - DELIVERY_LIMITS.maxObservationAgeMs,
    now,
    now,
    now - 86400000
  ).first<EligibleDelivery>();

  if (!result) return null;

  if (
    typeof result.email !== "string" ||
    result.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email) ||
    !Number.isFinite(result.observed_price) ||
    result.observed_price < 0 ||
    !Number.isFinite(result.target_price) ||
    result.target_price <= 0
  ) {
    return null;
  }

  return result;
}