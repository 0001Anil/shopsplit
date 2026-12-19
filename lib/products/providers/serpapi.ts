import type { Product } from "../types";

import {
  normalizeShoppingResponse
} from "../provider-normalization";

export async function searchSerpApi(
  query: string,
  apiKey: string,
  fetcher: typeof fetch = fetch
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

  const response = await fetcher(
    `https://serpapi.com/search.json?${params}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "error"
    }
  );

  if (!response.ok) {
    throw new Error(
      "Shopping data is temporarily unavailable."
    );
  }

  const data: unknown = await response.json();

  return normalizeShoppingResponse(data);
}
