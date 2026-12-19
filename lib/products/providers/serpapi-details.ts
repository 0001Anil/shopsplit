import type {
  ProductDetailsResponse
} from "../types";

import {
  normalizeProductDetailsResponse
} from "../details-normalization";

export async function getSerpApiProductDetails(
  token: string,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<ProductDetailsResponse> {

  if (
    typeof apiKey !== "string" ||
    !apiKey.trim() ||
    typeof token !== "string" ||
    !token.trim() ||
    token.length > 20000
  ) {
    throw new Error(
      "Product details are not configured."
    );
  }

  const params = new URLSearchParams({
    engine: "google_immersive_product",
    page_token: token,
    api_key: apiKey
  });

  const response = await fetcher(
    `https://serpapi.com/search.json?${params}`,
    {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "error"
    }
  );

  if (!response.ok) {
    throw new Error(
      "Product details are temporarily unavailable."
    );
  }

  const data: unknown = await response.json();

  return normalizeProductDetailsResponse(data);
}
