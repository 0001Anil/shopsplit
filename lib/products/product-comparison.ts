import type { ProductDetailsResponse } from "./types";

import { getSerpApiProductDetails } from "./providers/serpapi-details";

import {
  createDetailsCacheKey,
  getCachedProductDetails,
  saveCachedProductDetails
} from "./details-cache";

import {
  acquireSearchLock,
  releaseSearchLock
} from "./search-lock";

import {
  checkRateLimit,
  SEARCH_LIMITS
} from "./search-rate-limit";

import { executeProtectedApiRequest } from "./api-protection";

interface ProductComparisonOptions {
  db: D1Database;
  apiKey: string;
  clientId: string;
}

function unavailable(
  message: string
): ProductDetailsResponse {
  return {
    success: false,
    title: "Product comparison",
    brand: null,
    images: [],
    rating: null,
    reviewCount: null,
    sellers: [],
    message
  };
}

export async function compareProduct(
  token: string,
  options: ProductComparisonOptions
): Promise<ProductDetailsResponse> {
  const { db, apiKey, clientId } = options;

  if (
    !token ||
    token.length > 20000 ||
    !clientId
  ) {
    return unavailable("Invalid product selection.");
  }

  try {
    const limit = await checkRateLimit(
      db,
      `search:client:${clientId}`,
      SEARCH_LIMITS.requestsPerMinute,
      SEARCH_LIMITS.minuteMs
    );

    if (!limit.allowed) {
      return unavailable(
        "Too many requests. Please try again shortly."
      );
    }

    const cached = await getCachedProductDetails(
      db, token
    );

    if (cached) {
      return {
        ...cached,
        message: "Showing saved seller offers. Prices may change."
      };
    }

    if (!apiKey) {
      return unavailable(
        "Live product comparison is currently unavailable."
      );
    }

    const cacheKey = await createDetailsCacheKey(token);
    const lock = await acquireSearchLock(db, cacheKey);

    if (!lock) {
      return unavailable(
        "Product comparison is already being retrieved. Please try again shortly."
      );
    }

    try {
      const latest = await getCachedProductDetails(
        db, token
      );

      if (latest) {
        return {
          ...latest,
          message: "Showing saved seller offers. Prices may change."
        };
      }

      const result = await executeProtectedApiRequest(
        db,
        apiKey,
        clientId,
        () => getSerpApiProductDetails(token, apiKey)
      );

      if (result.success === false) {
        return unavailable(
          "Live seller comparison is temporarily unavailable. Please try again later."
        );
      }

      const details = result.data;

      if (details.success && details.sellers.length) {
        try {
          await saveCachedProductDetails(
            db, token, details
          );
        } catch {
          // Return available offers even if caching fails.
        }
      }

      return details;

    } finally {
      await releaseSearchLock(db, lock).catch(() => {});
    }

  } catch {
    return unavailable(
      "Product comparison is temporarily unavailable."
    );
  }
}
