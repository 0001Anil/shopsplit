import { priceHistoryAvailable } from "../price-tracking/server-config";
import type {
  Product,
  MarketplaceResult,
  SearchResponse
} from "./types";

import { searchSerpApi } from "./providers/serpapi";
import { recordPriceObservations } from "../price-tracking/observations";
import { recordPublicPrices } from "./public-prices";
import { getCachedProducts, saveCachedProducts, normalizeQuery } from "./cache";
import { createFallbackResponse, getFallbackLinks, type FallbackReason } from "./fallback";
import { checkRateLimit, SEARCH_LIMITS } from "./search-rate-limit";
import {
  createSearchLockKey,
  acquireSearchLock,
  releaseSearchLock
} from "./search-lock";
import { waitForCachedProducts } from "./cache-wait";
import { executeProtectedApiRequest } from "./api-protection";

export interface HybridSearchOptions {
  db: D1Database;
  apiKey: string;
  clientId: string;
}

const PROVIDER = "serpapi";

function liveResponse(
  query: string,
  products: Product[],
  cached: boolean
): SearchResponse {
  const grouped = new Map<string, MarketplaceResult>();

  for (const product of products) {
    if (!grouped.has(product.store)) {
      grouped.set(product.store, {
        store: product.store,
        status: "success",
        products: []
      });
    }

    grouped.get(product.store)!.products.push(product);
  }

  return {
    success: true,
    query,
    mode: "live",
    results: Array.from(grouped.values()),
    products,
    message: cached
      ? "Showing recently saved shopping results. Prices may change."
      : "Showing available shopping results. Verify prices on the retailer website."
  };
}

function fallback(
  query: string,
  reason: FallbackReason
) {
  return {
    ...createFallbackResponse(query, reason),
    links: getFallbackLinks(query)
  };
}

export async function searchHybridProducts(
  query: string,
  options: HybridSearchOptions
) {
  const cleanQuery = normalizeQuery(query);
  const { db, apiKey, clientId } = options;

  if (cleanQuery.length < 2 || cleanQuery.length > 150) {
    return {
      success: false,
      query: cleanQuery,
      mode: "links" as const,
      results: [],
      products: [],
      message: "Enter a product name between 2 and 150 characters."
    };
  }

  if (!clientId) {
    return fallback(cleanQuery, "not_configured");
  }

  try {
    const requestLimit = await checkRateLimit(
      db,
      `search:client:${clientId}`,
      SEARCH_LIMITS.requestsPerMinute,
      SEARCH_LIMITS.minuteMs
    );

    if (!requestLimit.allowed) {
      return {
        ...fallback(cleanQuery, "api_unavailable"),
        rateLimited: true as const,
        message: "Too many searches. Please try again shortly.",
        retryAfter: requestLimit.retryAfter
      };
    }

    const cached = await getCachedProducts(
      db, cleanQuery, PROVIDER
    );

    if (cached?.length) {
      return liveResponse(cleanQuery, cached, true);
    }

    if (!apiKey) {
      return fallback(cleanQuery, "not_configured");
    }

    const lockKey = createSearchLockKey(
      cleanQuery, PROVIDER
    );

    const lock = await acquireSearchLock(db, lockKey);

    if (!lock) {
      const shared = await waitForCachedProducts(
        db, cleanQuery, PROVIDER
      );

      if (shared?.length) {
        return liveResponse(cleanQuery, shared, true);
      }

      return fallback(cleanQuery, "api_unavailable");
    }

    try {
      const latestCache = await getCachedProducts(
        db, cleanQuery, PROVIDER
      );

      if (latestCache?.length) {
        return liveResponse(cleanQuery, latestCache, true);
      }

      const result = await executeProtectedApiRequest(
        db,
        apiKey,
        clientId,
        () => searchSerpApi(cleanQuery, apiKey)
      );

      if (result.success === false) {
        const reason: FallbackReason =
          result.reason === "quota_exhausted"
            ? "quota_exhausted"
            : result.reason === "quota_unknown"
              ? "quota_unknown"
              : result.reason === "not_configured"
                ? "not_configured"
                : "api_unavailable";

        return {
          ...fallback(cleanQuery, reason),
          retryAfter: result.retryAfter
        };
      }

      if (!result.data.length) {
        return fallback(cleanQuery, "no_results");
      }

      try {
        await saveCachedProducts(
          db, cleanQuery, PROVIDER, result.data
        );
      } catch {
        // Return fetched results even if caching fails.
      }

      try {
        if (await priceHistoryAvailable()) {
          await recordPriceObservations(db, result.data);
          await recordPublicPrices(db, result.data);
        }
      } catch {
        console.warn("Price observation recording failed.");
      }

      return liveResponse(
        cleanQuery, result.data, false
      );
    } finally {
      await releaseSearchLock(db, lock);
    }
  } catch {
    return fallback(cleanQuery, "api_unavailable");
  }
}
