import {
  checkRateLimit,
  SEARCH_LIMITS
} from "../../../lib/products/search-rate-limit";
import {
  readLimitedRequestBody,
  RequestBodyTooLargeError
} from "../../../lib/products/request-body";
import { getCloudflareAffiliateConfig } from "../../../lib/affiliate/cloudflare-config";
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { compareProduct } from "../../../lib/products/product-comparison";
import { resolveProductDetailsLinks } from "../../../lib/affiliate/seller-links";
import { getSearchClientId } from "../../../lib/products/search-identity";
import { getLiveShoppingPaused } from "../../../lib/admin/controls";

export async function POST(request: NextRequest) {
  const headers = {
    "Cache-Control": "no-store"
  };

  try {
    const contentType = (
      request.headers.get("content-type") || ""
    )
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (contentType !== "application/json") {
      return NextResponse.json({
        success: false,
        message: "Unsupported media type. Use application/json."
      }, {
        status: 415,
        headers
      });
    }

    let raw: string;

    try {
      raw = await readLimitedRequestBody(
        request,
        50000
      );
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return NextResponse.json({
          success: false,
          message: "Request is too large."
        }, { status: 413, headers });
      }

      return NextResponse.json({
        success: false,
        message: "Invalid request body."
      }, { status: 400, headers });
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({
        success: false,
        message: "Invalid request."
      }, { status: 400, headers });
    }

    const token = body?.token;
    const query = body?.query;

    if (
      typeof token !== "string" ||
      !token.trim() ||
      token.length > 20000 ||
      typeof query !== "string" ||
      query.trim().length < 2 ||
      query.length > 150
    ) {
      return NextResponse.json({
        success: false,
        message: "Invalid product selection."
      }, { status: 400, headers });
    }

    const { env } = await getCloudflareContext({
      async: true
    });

    if (await getLiveShoppingPaused(env.DB)) {
      return NextResponse.json({
        success: false,
        message: "Live product comparison is temporarily paused.",
      }, { status: 503, headers });
    }

    const config = env as typeof env & {
      SERPAPI_API_KEY?: string;
      SEARCH_IDENTITY_SECRET?: string;
    };

    const secret = config.SEARCH_IDENTITY_SECRET || "";

    if (secret.length < 32) {
      return NextResponse.json({
        success: false,
        message: "Product comparison is unavailable."
      }, { status: 503, headers });
    }

    const clientId = await getSearchClientId(
      request,
      secret
    );

    const limit = await checkRateLimit(
      env.DB,
      `search:client:${clientId}`,
      SEARCH_LIMITS.requestsPerMinute,
      SEARCH_LIMITS.minuteMs
    );

    if (!limit.allowed) {
      return NextResponse.json({
        success: false,
        message: "Too many requests. Please try again shortly.",
        retryAfter: limit.retryAfter
      }, {
        status: 429,
        headers: {
          ...headers,
          "Retry-After": String(limit.retryAfter)
        }
      });
    }

    const { getCachedProducts } = await import(
      "../../../lib/products/cache"
    );

    const products = await getCachedProducts(
      env.DB,
      query,
      "serpapi"
    );

    const validToken = products?.some(
      product => product.immersiveToken === token
    );

    if (!validToken) {
      return NextResponse.json({
        success: false,
        message: "Product selection expired. Please search again."
      }, { status: 400, headers });
    }



    const details = await compareProduct(token, {
      db: env.DB,
      apiKey: config.SERPAPI_API_KEY || "",
      clientId
    });

    return NextResponse.json(resolveProductDetailsLinks(details, await getCloudflareAffiliateConfig()), {
      headers
    });

  } catch {
    return NextResponse.json({
      success: false,
      message: "Product comparison is temporarily unavailable."
    }, { status: 503, headers });
  }
}
