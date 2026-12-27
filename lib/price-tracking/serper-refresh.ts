import { searchSerper } from "../products/providers/serper";
import { checkRateLimit } from "../products/search-rate-limit";
import { recordPriceObservations } from "./observations";
import type { ScheduledDeliveryEnv } from "./scheduled-delivery";

export type SerperEnv = ScheduledDeliveryEnv & { SERPER_API_KEY?: string };
type Watch = { product_id: string; retailer: string; title: string };
const DAY = 86400000;
const DAILY = 40;
const TRIAL = 1200;

function canonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchWatch(watch: Watch, offers: Awaited<ReturnType<typeof searchSerper>>) {
  // Both providers expose Google Shopping IDs. Never infer a match from rank or title alone.
  const id = watch.product_id.replace(/^serpapi-/, "serper-");
  const prices = new Set(offers.filter(offer =>
    offer.id === id && canonical(offer.store) === canonical(watch.retailer) &&
    canonical(offer.title) === canonical(watch.title)
  ).map(offer => offer.price));
  if (prices.size !== 1) return null;
  return { id: watch.product_id, store: watch.retailer, currency: "INR" as const, price: [...prices][0] };
}

export async function refreshWatchedPrices(env: SerperEnv) {
  const key = env.SERPER_API_KEY?.trim();
  if (!key || env.PRICE_TRACKING_ENABLED !== "true" || env.PRICE_HISTORY_ENABLED !== "true") return;
  const db = env.DB;

  // One Google product per tick. Prioritize new watches, then least recently attempted.
  const now = Date.now();
  const { results } = await db.prepare(`
    WITH candidate AS (
      SELECT w.product_id
      FROM price_watches w
      LEFT JOIN search_rate_limits r ON r.rate_key = 'serper:watch:' || w.product_id
      WHERE w.active = 1 AND w.currency = 'INR'
        AND (w.product_id LIKE 'serpapi-%' OR w.product_id LIKE 'serper-%')
        AND (r.expires_at IS NULL OR r.expires_at <= ?)
        AND NOT EXISTS (
          SELECT 1 FROM search_rate_limits
          WHERE expires_at > ? AND (
            (rate_key='serper:trial' AND request_count >= ?) OR
            (rate_key='serper:daily' AND request_count >= ?)
          )
        )
      ORDER BY r.window_started_at, w.created_at, w.product_id LIMIT 1
    )
    SELECT DISTINCT product_id, retailer, title FROM price_watches
    WHERE active = 1 AND currency = 'INR' AND product_id IN (SELECT product_id FROM candidate)
    ORDER BY retailer, title
  `).bind(now, now, TRIAL, DAILY).all<Watch>();
  const watch = results[0];
  if (!watch) return;

  // Reserve attempts before network I/O, so errors and overlapping cron runs cannot overspend.
  if (!(await checkRateLimit(db, "serper:watch:" + watch.product_id, 1, DAY)).allowed ||
      !(await checkRateLimit(db, "serper:daily", DAILY, DAY)).allowed ||
      !(await checkRateLimit(db, "serper:trial", TRIAL, 253402300799999 - now)).allowed) return;

  const offers = await searchSerper(watch.title, key);
  const matches = results.map(row => matchWatch(row, offers)).filter(row => row !== null);
  if (matches.length) await recordPriceObservations(db, matches, Date.now(), "serper");
  console.info("Serper background price check", { retailers: results.length, matched: matches.length });
}
