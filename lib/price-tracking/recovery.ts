import type { getCachedProducts } from "../products/cache";
import { generatePriceAlerts } from "./alerts";

type Database = Parameters<typeof getCachedProducts>[0];

export async function recoverPriceAlerts(db: Database) {
  const now = Date.now();

  const candidates = await db.prepare(`
    SELECT DISTINCT o.id, o.observed_at
    FROM price_observations o
    INNER JOIN price_watches w
      ON w.product_id = o.product_id
      AND w.retailer = o.retailer
      AND w.currency = o.currency
    WHERE o.source IN ('serpapi', 'serper')
      AND o.observed_at >= ?
      AND o.observed_at <= ?
      AND o.observed_at >= w.updated_at
      AND w.active = 1
      AND w.notifications_enabled = 1
      AND o.price <= w.target_price
      AND NOT EXISTS (
        SELECT 1 FROM price_alerts a
        WHERE a.watch_id = w.id
          AND a.observation_id = o.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM price_alerts a
        WHERE a.watch_id = w.id
          AND a.status IN ('pending', 'processing')
      )
      AND NOT EXISTS (
        SELECT 1 FROM price_alerts a
        WHERE a.watch_id = w.id
          AND a.status = 'sent'
          AND a.sent_at > ?
      )
      AND NOT EXISTS (
        SELECT 1 FROM price_observations newer
        WHERE newer.product_id = o.product_id
          AND newer.retailer = o.retailer
          AND newer.currency = o.currency
          AND newer.source IN ('serpapi', 'serper')
          AND newer.observed_at > o.observed_at
          AND newer.observed_at <= ?
      )
    ORDER BY o.observed_at DESC
    LIMIT 100
  `).bind(
    now - 86400000,
    now,
    now - 86400000,
    now
  ).all<{ id: string; observed_at: number }>();

  const result = {
    scanned: candidates.results.length,
    recovered: 0,
    failed: 0
  };

  for (const candidate of candidates.results) {
    try {
      result.recovered += await generatePriceAlerts(
        db,
        candidate.id
      );
    } catch {
      result.failed++;
    }
  }

  return result;
}