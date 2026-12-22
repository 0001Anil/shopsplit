import type { Product } from "../types";

import {
  normalizeShoppingResponse
} from "../provider-normalization";

export async function searchSerpApi(
  query: string,
  apiKey: string,
  fetcher?: typeof fetch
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

  let stage = "fetch";

  try {
    const url =
      `https://serpapi.com/search.json?${params}`;

    const options: RequestInit = {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "manual"
    };

    const response = fetcher
      ? await fetcher(url, options)
      : await fetch(url, options);

    console.info("[ShopSplit] Provider HTTP status", {
      status: response.status
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");

      let redirectHost = "unknown";
      let redirectPath = "unknown";

      if (location) {
        try {
          const destination = new URL(location, url);

          redirectHost = destination.hostname;

          redirectPath =
            destination.pathname === "/search"
              ? "/search"
              : destination.pathname === "/search.json"
                ? "/search.json"
                : "other";
        } catch {
          redirectHost = "invalid";
        }
      }

      console.info("[ShopSplit] Provider redirect", {
        status: response.status,
        redirectHost,
        redirectPath
      });

      throw new Error("Provider redirect requires verification.");
    }

    if (!response.ok) {
      throw new Error(
        "Shopping data is temporarily unavailable."
      );
    }

    stage = "parse";

    const data: unknown = await response.json();

    stage = "normalize";

    const products = normalizeShoppingResponse(data);

    console.info("[ShopSplit] Provider results", {
      acceptedProducts: products.length
    });

    return products;

  } catch (error) {

    const message =
      error instanceof Error
        ? error.message.toLowerCase()
        : "";

    console.error("[ShopSplit] Provider failure", {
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
      networkRelated: message.includes("network"),
      fetchRelated: message.includes("fetch"),
      unsupportedRelated: message.includes("unsupported")
    });

    throw error;
  }
}
