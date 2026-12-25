import { getSerpApiQuota } from "./quota";
import {
  acquireGlobalApiLock,
  releaseGlobalApiLock
} from "./global-api-lock";
import {
  checkRateLimit,
  peekRateLimit,
  SEARCH_LIMITS
} from "./search-rate-limit";

export type ApiProtectionReason =
  | "not_configured"
  | "api_busy"
  | "quota_unknown"
  | "quota_exhausted"
  | "client_rate_limited"
  | "api_unavailable";

export type ProtectedApiResult<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      reason: ApiProtectionReason;
      retryAfter?: number;
    };

export async function executeProtectedApiRequest<T>(
  db: D1Database,
  apiKey: string,
  clientId: string,
  operation: () => Promise<T>,
  quotaProvider: typeof getSerpApiQuota = getSerpApiQuota
): Promise<ProtectedApiResult<T>> {
  if (!apiKey || !clientId) {
    return {
      success: false,
      reason: "not_configured"
    };
  }

  try {
    const lock = await acquireGlobalApiLock(db);

    if (!lock) {
      return {
        success: false,
        reason: "api_busy",
        retryAfter: 5
      };
    }

    try {
      const clientPrecheck = await peekRateLimit(
        db,
        `fresh:client:${clientId}`,
        SEARCH_LIMITS.freshRequestsPerHour
      );

      if (!clientPrecheck.allowed) {
        return {
          success: false,
          reason: "client_rate_limited",
          retryAfter: clientPrecheck.retryAfter
        };
      }

      if (lock.expiresAt - Date.now() < 35000) {
        return {
          success: false,
          reason: "api_busy",
          retryAfter: 5
        };
      }

      const quota = await quotaProvider(apiKey);

      if (!quota.available) {
        return {
          success: false,
          reason: "quota_unknown"
        };
      }

      if (!quota.allowSearch || quota.remaining <= 5) {
        return {
          success: false,
          reason: "quota_exhausted"
        };
      }

      // Preserve the reduced hourly allowance when the provider quota is low.
      const restricted = quota.status === "restricted";

      const effectiveClientPrecheck = await peekRateLimit(
        db,
        `fresh:client:${clientId}`,
        restricted ? 2 : SEARCH_LIMITS.freshRequestsPerHour
      );

      if (!effectiveClientPrecheck.allowed) {
        return {
          success: false,
          reason: "client_rate_limited",
          retryAfter: effectiveClientPrecheck.retryAfter
        };
      }

      if (lock.expiresAt - Date.now() < 20000) {
        return {
          success: false,
          reason: "api_busy",
          retryAfter: 5
        };
      }

      const clientLimit = await checkRateLimit(
        db,
        `fresh:client:${clientId}`,
        restricted ? 2 : SEARCH_LIMITS.freshRequestsPerHour,
        SEARCH_LIMITS.hourMs
      );

      if (!clientLimit.allowed) {
        return {
          success: false,
          reason: "client_rate_limited",
          retryAfter: clientLimit.retryAfter
        };
      }

      if (lock.expiresAt - Date.now() < 20000) {
        return {
          success: false,
          reason: "api_busy",
          retryAfter: 5
        };
      }

      const data = await operation();

      return {
        success: true,
        data
      };
    } finally {
      await releaseGlobalApiLock(db, lock);
    }
  } catch {
    return {
      success: false,
      reason: "api_unavailable"
    };
  }
}
