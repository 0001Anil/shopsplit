import type { Product } from "../products/types";
import type { getCachedProducts } from "../products/cache";
import { cleanText, validPrice } from "./validation";
import { generatePriceAlerts } from "./alerts";

type Database = Parameters<typeof getCachedProducts>[0];

type ObservationResult = {
  received: number;
  eligible: number;
  recorded: number;
  skipped: number;
};

export async function recordPriceObservations(
  db: Database,
  products: Pick<Product, "id" | "store" | "price" | "currency">[],
  observedAt: number = Date.now(),
  source: "serpapi" | "serper" = "serpapi"
): Promise<ObservationResult> {

  const result: ObservationResult = {
    received: products.length,
    eligible: 0,
    recorded: 0,
    skipped: 0
  };

  if (
    !Number.isSafeInteger(observedAt) ||
    observedAt <= 0 ||
    observedAt > Date.now()
  ) {
    throw new Error("Invalid observation timestamp.");
  }

  const seen = new Set<string>();
  const candidates: [string, string, number][] = [];

  for (const product of products.slice(0, 100)) {

    const productId = cleanText(product.id, 500);
    const retailer = cleanText(product.store, 200);
    const price = product.price;

    if (
      !productId ||
      productId.startsWith("serpapi-untrackable-") ||
      !retailer ||
      typeof price !== "number" ||
      !validPrice(price) ||
      product.currency !== "INR"
    ) {
      continue;
    }

    const key = JSON.stringify([retailer, productId]);

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.eligible++;

    candidates.push([productId, retailer, price]);
  }

  if (candidates.length) {
    // Match all listings in one statement. Only watched, newly inserted
    // observations need IDs and subsequent alert processing.
    const { results } = await db.prepare(`
      INSERT INTO price_observations (
        id,
        product_id,
        retailer,
        price,
        currency,
        source,
        observed_at
      )
      SELECT lower(hex(randomblob(16))), json_extract(p.value, '$[0]'),
             json_extract(p.value, '$[1]'), json_extract(p.value, '$[2]'),
             'INR', ?, ?
      FROM json_each(?) AS p
      WHERE EXISTS (
        SELECT 1
        FROM price_watches
        WHERE product_id = json_extract(p.value, '$[0]')
          AND retailer = json_extract(p.value, '$[1]')
          AND currency = 'INR'
          AND active = 1
      )
      ON CONFLICT(
        retailer,
        product_id,
        observed_at
      ) DO NOTHING
      RETURNING id
    `).bind(source, observedAt, JSON.stringify(candidates)).all<{ id: string }>();
    result.recorded = results.length;
    for (const { id: observationId } of results) {
      try {
        await generatePriceAlerts(db, observationId);
      } catch {
        console.warn("Target price alert generation failed.");
      }
    }
  }

  result.skipped = result.received - result.recorded;

  return result;
}
