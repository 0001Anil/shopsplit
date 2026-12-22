import type {
  ProductDetailsResponse
} from "../types";

import {
  normalizeProductDetailsResponse
} from "../details-normalization";

export async function getSerpApiProductDetails(
  token: string,
  apiKey: string,
  fetcher?: typeof fetch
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

  let stage = "fetch";

  try {
    const url =
      `https://serpapi.com/search.json?${params}`;

    const options: RequestInit = {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "manual"
    };

    const response = fetcher
      ? await fetcher(url, options)
      : await fetch(url, options);

    console.info("[ShopSplit] Details HTTP status", {
      status: response.status
    });

    if (
      response.status >= 300 &&
      response.status < 400
    ) {
      console.info("[ShopSplit] Details redirect", {
        status: response.status
      });

      throw new Error(
        "Provider redirect requires verification."
      );
    }

    if (!response.ok) {
      throw new Error(
        "Product details are temporarily unavailable."
      );
    }

    stage = "parse";

    const data: unknown = await response.json();

    stage = "normalize";

    const details =
      normalizeProductDetailsResponse(data);

    console.info("[ShopSplit] Details results", {
      acceptedSellers: details.sellers.length,
      acceptedImages: details.images.length
    });

    return details;

  } catch (error) {

    const message =
      error instanceof Error
        ? error.message.toLowerCase()
        : "";

    console.error("[ShopSplit] Details failure", {
      stage,
      errorType:
        error instanceof Error
          ? error.name
          : "UnknownError",
      illegalInvocation: message.includes("illegal invocation"),
      cacheRelated: message.includes("cache"),
      redirectRelated: message.includes("redirect"),
      timeoutRelated: message.includes("timeout"),
      signalRelated: message.includes("signal"),
      networkRelated: message.includes("network")
    });

    throw error;
  }
}
