import { DELIVERY_LIMITS } from "./delivery-queue";

export type TargetHit = { watch_id: string; price: number; observed_at: number };

export async function getTargetHits(db: D1Database, userId: string, now = Date.now()) {
  const result = await db.prepare(`
    WITH recent_watches AS (
      SELECT id, product_id, retailer, currency, target_price, active, created_at, updated_at
      FROM price_watches
      WHERE user_id = ?1
      ORDER BY created_at DESC
      LIMIT 50
    )
    SELECT w.id AS watch_id, o.price, o.observed_at
    FROM recent_watches w
    JOIN price_observations o ON o.id = (
      SELECT latest.id
      FROM price_observations latest
      WHERE latest.product_id = w.product_id
        AND latest.retailer = w.retailer
        AND latest.currency = w.currency
        AND latest.source IN ('serpapi', 'serper')
        AND latest.observed_at BETWEEN MAX(w.created_at, w.updated_at, ?2) AND ?3
      ORDER BY latest.observed_at DESC
      LIMIT 1
    )
    WHERE w.active = 1 AND o.price <= w.target_price
    ORDER BY o.observed_at DESC, w.id
  `).bind(userId, now - DELIVERY_LIMITS.maxObservationAgeMs, now).all<TargetHit>();
  return result.results;
}
