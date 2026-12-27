import type { getCachedProducts } from "../products/cache";

type Database = Parameters<typeof getCachedProducts>[0];

export async function generatePriceAlerts(
  db: Database,
  observationId: string
): Promise<number> {

  if (
    typeof observationId !== "string" ||
    !observationId.trim() ||
    observationId.length > 100
  ) {
    throw new Error("Invalid observation ID.");
  }

  const now = Date.now();

  const result = await db.prepare(`
    INSERT INTO price_alerts (
      id,
      watch_id,
      observation_id,
      observed_price,
      target_price,
      status,
      attempts,
      created_at
    )
    SELECT
      lower(hex(randomblob(16))),
      w.id,
      o.id,
      o.price,
      w.target_price,
      'pending',
      0,
      ?
    FROM price_watches w
    INNER JOIN price_observations o
      ON o.product_id = w.product_id
      AND o.retailer = w.retailer
      AND o.currency = w.currency
    WHERE o.id = ?
      AND o.source IN ('serpapi', 'serper')
      AND w.active = 1
      AND w.notifications_enabled = 1
      AND o.price <= w.target_price
      AND o.observed_at >= w.updated_at
      AND o.observed_at <= ?
      AND o.observed_at >= ?
      AND NOT EXISTS (
        SELECT 1
        FROM price_alerts a
        WHERE a.watch_id = w.id
          AND a.status IN ('pending', 'processing')
      )
      AND NOT EXISTS (
        SELECT 1
        FROM price_alerts a
        WHERE a.watch_id = w.id
          AND a.status = 'sent'
          AND a.sent_at > ?
      )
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
    ON CONFLICT(watch_id, observation_id)
    DO NOTHING
  `).bind(
    now,
    observationId,
    now,
    now - 86400000,
    now - 86400000,
    now
  ).run();

  return result.meta.changes ?? 0;
}