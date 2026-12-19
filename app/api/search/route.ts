import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { searchHybridProducts } from "../../../lib/products/hybrid-search";
import { getSearchClientId } from "../../../lib/products/search-identity";
import {
  createFallbackResponse,
  getFallbackLinks
} from "../../../lib/products/fallback";

export async function GET(request: NextRequest) {
  const query =
    request.nextUrl.searchParams.get("q")?.trim() || "";

  const headers = {
    "Cache-Control": "no-store"
  };

  if (query.length < 2 || query.length > 150) {
    return NextResponse.json(
      {
        success: false,
        error: "Enter a product name between 2 and 150 characters."
      },
      { status: 400, headers }
    );
  }

  try {
    const { env } = await getCloudflareContext({
      async: true
    });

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

    const products =
      response.products ??
      response.results.flatMap(result => result.products);

    return NextResponse.json(
      {
        ...response,
        products
      },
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
