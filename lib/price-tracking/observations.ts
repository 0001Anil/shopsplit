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
  products: Product[],
  observedAt: number = Date.now()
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

  for (const product of products.slice(0, 100)) {

    const productId = cleanText(product.id, 500);
    const retailer = cleanText(product.store, 200);
    const price = product.price;

    if (
      !productId ||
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

    const observationId = crypto.randomUUID();

    const inserted = await db.prepare(`
      INSERT INTO price_observations (
        id,
        product_id,
        retailer,
        price,
        currency,
        source,
        observed_at
      )
      SELECT ?, ?, ?, ?, 'INR', 'serpapi', ?
      WHERE EXISTS (
        SELECT 1
        FROM price_watches
        WHERE product_id = ?
          AND retailer = ?
          AND currency = 'INR'
          AND active = 1
      )
      ON CONFLICT(
        retailer,
        product_id,
        observed_at
      ) DO NOTHING
    `).bind(
      observationId,
      productId,
      retailer,
      price,
      observedAt,
      productId,
      retailer
    ).run();

    const changes = inserted.meta.changes ?? 0;

    result.recorded += changes;

    if (changes > 0) {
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