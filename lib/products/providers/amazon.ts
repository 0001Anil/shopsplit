
import type { MarketplaceResult } from "../types";

import { amazonLink } from "../../affiliate/amazon";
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

  const searchUrl = amazonLink(cleanQuery);

  return {
    store: "Amazon",
    status: "success",
    message: "Check current prices and availability on Amazon.in.",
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
