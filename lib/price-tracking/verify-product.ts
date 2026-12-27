import { getCachedProducts } from "../products/cache";
import type { Product } from "../products/types";
import { cleanText, validPrice } from "./validation";

type CacheDatabase = Parameters<typeof getCachedProducts>[0];

export async function verifyTrackedProduct(
  db: CacheDatabase,
  query: unknown,
  productId: unknown,
  retailer: unknown
): Promise<Product | null> {
  const searchQuery = cleanText(query, 150);
  const id = cleanText(productId, 500);
  const store = cleanText(retailer, 200);

  if (!searchQuery || searchQuery.length < 2 || !id || id.startsWith("serpapi-untrackable-") || !store) {
    return null;
  }


  const products = await getCachedProducts(db, searchQuery, "serpapi");

  if (!products) return null;

  const product = products.find(
    item => item.id === id && item.store === store
  );

  if (
    !product ||
    !validPrice(product.price) ||
    product.currency !== "INR"
  ) {
    return null;
  }

  try {
    const url = new URL(product.url);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }
  } catch {
    return null;
  }

  return product;
}