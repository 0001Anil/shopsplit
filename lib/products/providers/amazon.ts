
import type { MarketplaceResult } from "../types";

export async function searchAmazon(
  query: string
): Promise<MarketplaceResult> {
  const cleanQuery = query.trim();

  if (!cleanQuery) {
    return {
      store: "Amazon",
      status: "error",
      products: [],
      message: "Please enter a product name.",
    };
  }

  const searchUrl =
    `https://www.amazon.in/s?k=${encodeURIComponent(cleanQuery)}`;

  return {
    store: "Amazon",
    status: "unavailable",
    message: "Live Amazon product data is not connected yet.",
    products: [
      {
        id: `amazon-search-${encodeURIComponent(cleanQuery)}`,
        store: "Amazon",
        title: `Search ${cleanQuery} on Amazon`,
        price: null,
        originalPrice: null,
        currency: "INR",
        rating: null,
        reviewCount: null,
        image: null,
        url: searchUrl,
        brand: null,
        category: null,
        inStock: null,
        lastUpdated: null,
      },
    ],
  };
}
