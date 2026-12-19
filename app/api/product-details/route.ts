import { getCloudflareAffiliateConfig } from "../../../lib/affiliate/cloudflare-config";
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { compareProduct } from "../../../lib/products/product-comparison";
import { resolveProductDetailsLinks } from "../../../lib/affiliate/seller-links";
import { getSearchClientId } from "../../../lib/products/search-identity";

export async function POST(request: NextRequest) {
  const headers = {
    "Cache-Control": "no-store"
  };

  try {
    const raw = await request.text();

    if (raw.length > 50000) {
      return NextResponse.json({
        success: false,
        message: "Request is too large."
      }, { status: 413, headers });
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

    const clientId = await getSearchClientId(
      request,
      secret
    );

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
