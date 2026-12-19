
import { NextRequest, NextResponse } from "next/server";
import { searchProducts } from "../../../lib/products/search";

export async function GET(request: NextRequest) {
  const query =
    request.nextUrl.searchParams.get("q")?.trim() || "";

  if (!query) {
    return NextResponse.json(
      {
        success: false,
        error: "Please enter a product name.",
      },
      { status: 400 }
    );
  }

  if (query.length > 150) {
    return NextResponse.json(
      {
        success: false,
        error: "Product name is too long.",
      },
      { status: 400 }
    );
  }

  try {
    const response = await searchProducts(query);

    const products = response.results.flatMap(
      (result) => result.products
    );

    return NextResponse.json(
      {
        ...response,
        products,
      },
      {
        status: response.success ? 200 : 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Search is temporarily unavailable.",
      },
      { status: 500 }
    );
  }
}
