
import { searchAmazon } from "./providers/amazon";
import { searchFlipkart } from "./providers/flipkart";
import { searchMyntra } from "./providers/myntra";

import type {
  Marketplace,
  MarketplaceResult,
  SearchResponse,
} from "./types";

async function safeSearch(
  store: Marketplace,
  provider: () => Promise<MarketplaceResult>
): Promise<MarketplaceResult> {
  try {
    return await provider();
  } catch {
    return {
      store,
      status: "error",
      products: [],
      message: `${store} is temporarily unavailable.`,
    };
  }
}

export async function searchProducts(
  query: string
): Promise<SearchResponse> {
  const cleanQuery = query.trim();

  if (!cleanQuery) {
    return {
      success: false,
      query: "",
      mode: "links",
      results: [],
      message: "Please enter a product name.",
    };
  }

  const results = await Promise.all([
    safeSearch("Amazon", () => searchAmazon(cleanQuery)),
    safeSearch("Flipkart", () => searchFlipkart(cleanQuery)),
    safeSearch("Myntra", () => searchMyntra(cleanQuery)),
  ]);

  const hasResults = results.some(
    (result) => result.products.length > 0
  );

  return {
    success: hasResults,
    query: cleanQuery,
    mode: "links",
    results,
    message: hasResults
      ? "Marketplace search links. Live prices are not connected yet."
      : "Marketplace search is temporarily unavailable.",
  };
}
