import { NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getLiveShoppingPaused } from "../../../lib/admin/controls";
import { isSameOrigin } from "../../../lib/auth/require-user";
import { executeProtectedApiRequest } from "../../../lib/products/api-protection";
import { getSearchClientId } from "../../../lib/products/search-identity";
import { checkRateLimit, SEARCH_LIMITS } from "../../../lib/products/search-rate-limit";
import { findPhotoMatches, readPhoto } from "../../../lib/products/image-search";

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  const unavailable = "Image search could not start. Please try again later.";
  const configuration = "Image search is not configured on this server.";
  const limited = "Search limit reached. Please try again later.";
  // Next.js normalizes 127.0.0.1 to localhost in the development request URL.
  const url = new URL(request.url);
  const localOrigin = process.env.NODE_ENV === "development" && url.hostname === "localhost" &&
    request.headers.get("host") === url.host.replace("localhost", "127.0.0.1") &&
    request.headers.get("origin") === url.origin.replace("localhost", "127.0.0.1");
  if (!isSameOrigin(request) && !localOrigin) return fail(403, "Invalid request origin.");
  try {
    const { env } = await getCloudflareContext({ async: true });
    const { DB, SERPAPI_API_KEY: key, SEARCH_IDENTITY_SECRET: secret } = env as CloudflareEnv & {
      SERPAPI_API_KEY?: string; SEARCH_IDENTITY_SECRET?: string;
    };
    if (!DB || !key || !secret || secret.length < 32) return fail(503, configuration);
    if (await getLiveShoppingPaused(DB)) return fail(503, "Live product searches are paused.");
    const client = await getSearchClientId(request, secret);
    const limit = await checkRateLimit(DB, "search:client:" + client,
      SEARCH_LIMITS.requestsPerMinute, SEARCH_LIMITS.minuteMs);
    if (!limit.allowed) return fail(429, limited);
    const photo = await readPhoto(request);
    if (!photo) return fail(400, "Invalid photo. Try another image.");
    const result = await executeProtectedApiRequest(DB, key, client, async () => {
      try {
        return await findPhotoMatches(photo, key);
      } catch (error) {
        if (error instanceof Error && /^Photo (upload|search) unavailable \(\d{3}\)$/.test(error.message))
          return fail(502, error.message + ". Please try again later.");
        if (error instanceof Error && error.name === "TimeoutError")
          return fail(504, "Image search timed out. Try again.");
        return fail(502, "The image provider could not process this photo. Try another photo or retry later.");
      }
    });
    if (result.success === false) {
      switch (result.reason) {
        case "client_rate_limited": return fail(429, limited);
        case "api_busy": return fail(503, "Another search is running. Try again in a few seconds.");
        case "quota_unknown": return fail(503, "Could not verify the search quota. Try again shortly.");
        case "quota_exhausted": return fail(503, "The site's search limit has been reached.");
        case "not_configured": return fail(503, configuration);
        default: return fail(503, unavailable);
      }
    }
    if (result.data instanceof Response) return result.data;
    return Response.json({ matches: result.data }, { headers });
  } catch {
    return fail(503, unavailable);
  }
}
