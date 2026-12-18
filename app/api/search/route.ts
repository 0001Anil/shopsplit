import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() || "";

  if (!query) {
    return NextResponse.json(
      { error: "Please enter a product name." },
      { status: 400 }
    );
  }

  const encodedQuery = encodeURIComponent(query);

  const products = [
    {
      id: 1,
      store: "Amazon",
      title: `${query} - Demo listing`,
      price: 1299,
      rating: 4.2,
      image: null,
     url: `https://www.amazon.in/s?k=${encodedQuery}&tag=shopsplit-21`,
    },
    {
      id: 2,
      store: "Flipkart",
      title: `${query} - Demo listing`,
      price: 999,
      rating: 4.3,
      image: null,
      url: `https://www.flipkart.com/search?q=${encodedQuery}`,
    },
    {
      id: 3,
      store: "Myntra",
      title: `${query} - Demo listing`,
      price: 1199,
      rating: 4.5,
      image: null,
      url: `https://www.myntra.com/${encodeURIComponent(
        query.replace(/\s+/g, "-")
      )}`,
    },
  ];

  return NextResponse.json({
    success: true,
    query,
    mode: "demo",
    message: "Illustrative data only. Not live retailer prices.",
    products,
  });
}