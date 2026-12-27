import type { Product } from "./types";
import { validateCachedProducts } from "./product-validation";
import { amazonDestination, isAmazonIndia } from "../affiliate/amazon";
import { amazonPrice } from "./amazon-price";

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function cleanString(
  value: unknown,
  maxLength: number
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.trim();

  return cleaned.length > 0 &&
    cleaned.length <= maxLength
      ? cleaned
      : null;
}

function safeHttpsUrl(
  value: unknown
): string | null {
  if (
    typeof value !== "string" ||
    value.length > 16000
  ) {
    return null;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function safeRating(
  value: unknown
): number | null {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 5
  ) ? value : null;
}

function safeReviewCount(
  value: unknown
): number | null {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  ) ? value : null;
}

export function normalizeShoppingResponse(
  data: unknown
): Product[] {

  if (!isRecord(data)) {
    throw new Error("Invalid shopping response.");
  }

  if (data.error) {
    throw new Error("Shopping API request failed.");
  }

  if (data.shopping_results === undefined) {
    return [];
  }

  if (!Array.isArray(data.shopping_results)) {
    throw new Error("Invalid shopping results.");
  }

  const products: Product[] = [];
  const updatedAt = new Date().toISOString();

  for (const [index, item] of
    data.shopping_results.slice(0, 100).entries()) {

    if (!isRecord(item)) continue;

    const title = cleanString(item.title, 1000);
    const store = cleanString(item.source, 200);

    if (!title || !store) continue;

    if (isAmazonIndia(store)) {
      const url = amazonDestination(title, item.link, item.product_link);
      products.push({
        id: "amazon-" + (cleanString(item.product_id, 200) ?? String(index)),
        store: "Amazon.in", title, url, currency: "INR",
        price: amazonPrice(item.extracted_price, item.price),
        originalPrice: null, inStock: null, rating: null,
        reviewCount: null, image: null, brand: null, category: null,
        lastUpdated: updatedAt
      });
      continue;
    }
    // Other marketplaces are outside the India programme.
    if (/amazon/i.test(store)) continue;

    const url =
      safeHttpsUrl(item.link) ??
      safeHttpsUrl(item.product_link);

    if (!url) continue;

    const priceText = cleanString(item.price, 200);

    const price =
      typeof item.extracted_price === "number" &&
      Number.isFinite(item.extracted_price) &&
      item.extracted_price >= 0 &&
      priceText?.includes("\u20B9")
        ? item.extracted_price
        : null;

    // A search result position is not a stable product identifier.
    const productId = cleanString(item.product_id, 200);
    const oldPriceText = cleanString(item.old_price, 200);
    const originalPrice = price !== null && typeof item.extracted_old_price === "number"
      && Number.isFinite(item.extracted_old_price) && item.extracted_old_price > price
      && oldPriceText?.includes("₹") ? item.extracted_old_price : null;

    products.push({
      id: productId ? `serpapi-${productId}` : `serpapi-untrackable-${index}`,
      store,
      title,
      price,
      originalPrice,
      currency: "INR",
      rating: safeRating(item.rating),
      reviewCount: safeReviewCount(item.reviews),
      image: safeHttpsUrl(item.thumbnail),
      url,
      brand: null,
      category: null,
      inStock: null,
      lastUpdated: updatedAt,
      immersiveToken:
        cleanString(
          item.immersive_product_page_token,
          20000
        ) ?? undefined,
      affiliateUrl: null,
      isAffiliate: false,
      priceText: priceText ?? undefined
    });
  }

  return validateCachedProducts(products) ?? [];
}
