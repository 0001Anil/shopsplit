import { catalog, matchModel, indiaDay, type Row } from "./catalog";
import type { Product } from "./types";

// Keep every current retailer. For earlier dates the public charts use only
// daily lows. Older dates still contribute to the lifetime statistics.
export async function publicHistory(
  db: D1Database,
  slugs: string[],
  now: number,
) {
  const today = indiaDay(now);
  const models = slugs.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `
    WITH daily AS (
      SELECT slug,day,min(price) AS low,max(observed) AS latest
      FROM public_prices
      WHERE slug IN (${models}) AND day<=? AND observed<=?
      GROUP BY slug,day
    )
    SELECT slug,day,store,price,observed,NULL AS high,NULL AS total
    FROM public_prices WHERE slug IN (${models}) AND day=? AND observed<=?
    UNION ALL
    SELECT slug,day,'',low,latest,NULL,NULL FROM daily WHERE day>=? AND day<?
    UNION ALL
    SELECT slug,NULL,'',min(low),max(latest),max(low),count(*) FROM daily GROUP BY slug
  `,
    )
    .bind(...slugs, today, now, ...slugs, today, now, today - 89, today)
    .all<Row & { high: number | null; total: number | null }>();
  const history = new Map<
    string,
    { rows: Row[]; low: number; high: number; total: number; updated: number }
  >();
  for (const slug of slugs) {
    const summary = results.find((r) => r.slug === slug && r.total !== null);
    if (!summary) continue;
    history.set(slug, {
      rows: results.filter((r) => r.slug === slug && r.total === null),
      low: summary.price,
      high: summary.high!,
      total: summary.total!,
      updated: summary.observed,
    });
  }
  return history;
}
export async function recordPublicPrices(
  db: D1Database,
  products: Product[],
  now = Date.now(),
) {
  const offers = new Map<string, Row>();
  for (const item of products.slice(0, 100)) {
    const model = matchModel(item.title);
    const store = item.store.trim().toLowerCase();
    if (
      !model ||
      /amazon/i.test(store) ||
      item.inStock === false ||
      item.currency !== "INR" ||
      !Number.isFinite(item.price) ||
      item.price < model.floor ||
      item.price > 200000 ||
      !/^[-a-z0-9 .&]{2,60}$/.test(store)
    )
      continue;
    const key = model.slug + ":" + store;
    if (!offers.has(key) || offers.get(key).price > item.price)
      offers.set(key, {
        slug: model.slug,
        day: indiaDay(now),
        store,
        price: item.price,
        observed: now,
      });
  }
  if (offers.size)
    await db.batch(
      [...offers.values()].map((o) =>
        db
          .prepare(
            "INSERT INTO public_prices(slug,day,store,price,observed) VALUES(?,?,?,?,?) ON CONFLICT(slug,day,store) DO UPDATE SET price=excluded.price, observed=excluded.observed WHERE excluded.observed>public_prices.observed",
          )
          .bind(o.slug, o.day, o.store, o.price, o.observed),
      ),
    );
}
export async function readPrices(db: D1Database, slug?: string, firstDay = 0) {
  const models = slug ? [slug] : catalog.map((m) => m.slug);
  return (
    await db
      .prepare(
        "SELECT slug,day,store,price,observed FROM public_prices WHERE slug IN (" +
          models.map(() => "?").join(",") +
          ") AND day>=? ORDER BY day DESC,price",
      )
      .bind(...models, firstDay)
      .all<Row>()
  ).results;
}
