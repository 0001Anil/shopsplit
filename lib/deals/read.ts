import { categories, type Offer } from "./catalog";
import { indiaDay, dayMs } from "../products/catalog";
import { selectOffers } from "./offers";
import type { Product } from "../products/types";
type Deals = Map<string, { updated: number; offers: Offer[]; source: string }>;
// Cache only completed public snapshots. Never retain in-flight requests,
// fallbacks, or account-specific data between Worker invocations.
const snapshots = new WeakMap<
  D1Database,
  { until: number; day: number; data: Deals }
>();
export async function readDeals(db: D1Database, now = Date.now()) {
  const today = indiaDay(now);
  const snapshot = snapshots.get(db);
  if (snapshot && snapshot.day === today && now < snapshot.until)
    return snapshot.data;
  const results = new Map<
    string,
    { updated: number; offers: Offer[]; source: string }
  >();
  try {
    const rows = await db
      .prepare(
        `SELECT category,offers,updated_at FROM daily_deal_jobs d
         WHERE status='ready' AND day>=?
         AND NOT EXISTS (SELECT 1 FROM daily_deal_jobs newer
            WHERE newer.category=d.category AND newer.day>d.day AND newer.status='ready')`,
      )
      .bind(indiaDay(now) - 1)
      .all<{ category: string; offers: string; updated_at: number }>();
    for (const row of rows.results)
      if (!results.has(row.category))
        results.set(row.category, {
          updated: row.updated_at,
          offers: JSON.parse(row.offers),
          source: "DataForSEO",
        });
  } catch {
    console.warn("Daily deals table unavailable");
  }
  if (
    categories.every(
      (c) =>
        indiaDay(results.get(c.id)?.updated ?? 0) === today &&
        results.get(c.id)?.offers.length,
    )
  ) {
    snapshots.set(db, { day: today, until: now + 300000, data: results });
  } else if (results.size < categories.length) {
    try {
      const cached = await db
        .prepare(
          "SELECT response_json,created_at FROM search_cache WHERE expires_at>? AND created_at>? ORDER BY created_at DESC LIMIT 8",
        )
        .bind(now, now - dayMs)
        .all<{ response_json: string; created_at: number }>();
      for (const row of cached.results) {
        if (results.size === categories.length) break;
        const items = (JSON.parse(row.response_json) as Product[]).map((p) => ({
          type: "google_shopping_serp",
          title: p.title,
          seller: p.store,
          currency: p.currency,
          price: p.price,
          product_images: [p.image],
          old_price: p.originalPrice,
          product_rating: { value: p.rating, votes_count: p.reviewCount },
        }));
        for (const c of categories) {
          if (results.has(c.id)) continue;
          const offers = selectOffers(c, items);
          if (offers.length)
            results.set(c.id, {
              updated: row.created_at,
              offers,
              source: "ShopSplit search",
            });
        }
      }
    } catch {
      console.warn("Recent listings unavailable");
    }
  }
  return results;
}
