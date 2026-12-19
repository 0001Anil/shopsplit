import type { Product } from "../types";

interface ShoppingItem {
  product_id?: string;
  title?: string;
  source?: string;
  price?: string;
  extracted_price?: number;
  rating?: number;
  reviews?: number;
  thumbnail?: string;
  link?: string;
  product_link?: string;
  immersive_product_page_token?: string;
}

export async function searchSerpApi(
  query: string,
  apiKey: string
): Promise<Product[]> {
  if (!apiKey) {
    throw new Error("SerpApi is not configured.");
  }

  const params = new URLSearchParams({
    engine: "google_shopping",
    q: query.trim(),
    gl: "in",
    hl: "en",
    api_key: apiKey
  });

  const response = await fetch(
    `https://serpapi.com/search.json?${params}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    }
  );

  if (!response.ok) {
    throw new Error("Shopping data is temporarily unavailable.");
  }

  const data = await response.json() as {
    error?: string;
    shopping_results?: ShoppingItem[];
  };

  if (data.error) {
    throw new Error("Shopping API request failed.");
  }

  const products: Product[] = [];

  for (const [index, item] of
    (data.shopping_results ?? []).entries()) {

    if (!item.title || !item.source) continue;

    // Exclude Amazon live data until permissions are confirmed.
    if (/amazon/i.test(item.source)) continue;

    const url = item.link || item.product_link;

    if (!url) continue;

    try {
      if (new URL(url).protocol !== "https:") continue;
    } catch {
      continue;
    }

    products.push({
      id: `serpapi-${item.product_id || index}`,
      store: item.source,
      title: item.title,
      price:
        typeof item.extracted_price === "number" &&
        Number.isFinite(item.extracted_price) &&
        item.extracted_price >= 0 &&
        item.price?.includes("\u20B9")
          ? item.extracted_price
          : null,
      originalPrice: null,
      currency: "INR",
      rating: item.rating ?? null,
      reviewCount: item.reviews ?? null,
      image: item.thumbnail ?? null,
      url,
      brand: null,
      category: null,
      inStock: null,
      lastUpdated: new Date().toISOString(),
      immersiveToken: item.immersive_product_page_token,
      affiliateUrl: null,
      isAffiliate: false,
      priceText: item.price
    });
  }

  return products;
}
