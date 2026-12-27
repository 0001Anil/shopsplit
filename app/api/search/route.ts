import { recordSearch } from "../../../lib/search-history/storage";
import { getLiveShoppingPaused } from "../../../lib/admin/controls";
import { validateSearchQuery } from "../../../lib/products/search-query";
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { searchHybridProducts } from "../../../lib/products/hybrid-search";
import { getSearchClientId } from "../../../lib/products/search-identity";
import {
  createFallbackResponse,
  getFallbackLinks
} from "../../../lib/products/fallback";

export async function GET(request: NextRequest) {
  const headers = {
    "Cache-Control": "no-store"
  };

  const validation = validateSearchQuery(
    request.nextUrl.searchParams
  );

  if (validation.success === false) {
    return NextResponse.json(
      {
        success: false,
        error: validation.error
      },
      { status: 400, headers }
    );
  }

  const query = validation.query;

  try {
    const { env } = await getCloudflareContext({
      async: true
    });

    if (await getLiveShoppingPaused(env.DB)) {
      return NextResponse.json({
        ...createFallbackResponse(query, "paused"),
        links: getFallbackLinks(query),
      }, { headers });
    }

    const config = env as typeof env & {
      SERPAPI_API_KEY?: string;
      SEARCH_IDENTITY_SECRET?: string;
    };

    const apiKey = config.SERPAPI_API_KEY || "";
    const identitySecret =
      config.SEARCH_IDENTITY_SECRET || "";

    if (identitySecret.length < 32) {
      return NextResponse.json(
        {
          ...createFallbackResponse(query, "not_configured"),
          links: getFallbackLinks(query)
        },
        { status: 200, headers }
      );
    }

    const clientId = await getSearchClientId(
      request,
      identitySecret
    );

    const response = await searchHybridProducts(
      query,
      {
        db: env.DB,
        apiKey,
        clientId
      }
    );

    if (
      "rateLimited" in response &&
      response.rateLimited === true
    ) {
      const retryAfter =
        "retryAfter" in response &&
        typeof response.retryAfter === "number" &&
        Number.isFinite(response.retryAfter)
          ? Math.max(1, Math.ceil(response.retryAfter))
          : 60;

      return NextResponse.json(
        {
          success: false,
          error: "Too many searches. Please try again shortly.",
          retryAfter
        },
        {
          status: 429,
          headers: {
            ...headers,
            "Retry-After": String(retryAfter)
          }
        }
      );
    }

    if (
      response.success === true &&
      request.headers.get("X-ShopSplit-Search") === "1" &&
      request.headers.get("Sec-Fetch-Site") === "same-origin"
    ) {
      try {
        await recordSearch(query);
      } catch {
        // History failures must not interrupt shopping.
      }
    }

    const products =
      response.products ??
      response.results.flatMap(result => result.products);

    // The homepage only consumes the ranked list. Keep grouped results for other clients.
    const flat = request.headers.get("X-ShopSplit-Format") === "flat";
    return NextResponse.json(
      { ...response, products, results: flat ? undefined : response.results },
      {
        status: response.success ? 200 : 400,
        headers
      }
    );
  } catch {
    return NextResponse.json(
      {
        ...createFallbackResponse(query, "api_unavailable"),
        links: getFallbackLinks(query)
      },
      { status: 200, headers }
    );
  }
}
