import type { MarketplaceResult, SearchResponse } from "./types";

import { amazonLink } from "../affiliate/amazon";
export type FallbackReason =
  | "quota_exhausted"
  | "api_unavailable"
  | "quota_unknown"
  | "not_configured"
  | "paused"
  | "no_results";

const messages: Record<FallbackReason, string> = {
  quota_exhausted:
    "Live price comparison is temporarily limited.",
  api_unavailable:
    "Live shopping results are temporarily unavailable.",
  quota_unknown:
    "Live shopping availability could not be verified.",
  not_configured:
    "Live shopping search is currently unavailable.",
  paused:
    "Live shopping lookups are temporarily paused.",
  no_results:
    "No matching live products were found.",
};

export function createFallbackResponse(
  query: string,
  reason: FallbackReason
): SearchResponse {
  const results: MarketplaceResult[] = [
    "Amazon",
    "Flipkart",
    "Myntra",
    "AJIO",
    "Nykaa Fashion",
  ].map((store) => ({
    store,
    status: "unavailable",
    products: [],
    message: messages[reason],
  }));

  return {
    success: true,
    query,
    mode: "links",
    results,
    products: [],
    message:
      messages[reason] +
      " You can continue searching directly on shopping websites.",
  };
}

export function getFallbackLinks(query: string) {
  const q = encodeURIComponent(query.trim());

  return [
    {
      store: "Amazon",
      url: amazonLink(query),
    },
    {
      store: "Flipkart",
      url: `https://www.flipkart.com/search?q=${q}`,
    },
    {
      store: "Myntra",
      url: `https://www.myntra.com/${q}`,
    },
    {
      store: "AJIO",
      url: `https://www.ajio.com/search/?text=${q}`,
    },
    {
      store: "Nykaa Fashion",
      url: `https://www.nykaafashion.com/catalogsearch/result/?q=${q}`,
    },
  ];
}
