import type {
  ProductDetailsResponse,
  SellerOffer
} from "./types";

import {
  isValidSellerOffer
} from "./details-validation";
import { amazonDestination, isAmazonIndia } from "../affiliate/amazon";
import { amazonPrice } from "./amazon-price";

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function cleanString(
  value: unknown,
  maxLength: number
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.trim();

  return cleaned.length > 0 &&
    cleaned.length <= maxLength
    ? cleaned
    : null;
}

function safeHttpsUrl(
  value: unknown
): string | null {
  const text = cleanString(value, 16000);

  if (!text) return null;

  try {
    const url = new URL(text);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
    ) ? url.href : null;

  } catch {
    return null;
  }
}

function safePrice(
  value: unknown,
  text: unknown
): number | null {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    typeof text === "string" &&
    text.includes("\u20B9")
  ) ? value : null;
}

function safeRating(
  value: unknown
): number | null {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 5
  ) ? value : null;
}

function safeReviewCount(
  value: unknown
): number | null {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  ) ? value : null;
}

export function normalizeProductDetailsResponse(
  data: unknown
): ProductDetailsResponse {

  if (
    !isRecord(data) ||
    data.error ||
    !isRecord(data.product_results)
  ) {
    throw new Error(
      "Invalid product details response."
    );
  }

  const product = data.product_results;

  const title =
    cleanString(product.title, 1000) ??
    "Product details";

  const brand =
    cleanString(product.brand, 200);

  const sellers: SellerOffer[] = [];

  const stores = product.stores === undefined
    ? []
    : product.stores;

  if (!Array.isArray(stores)) {
    throw new Error(
      "Invalid seller data structure."
    );
  }

  for (const store of stores.slice(0, 100)) {

    if (!isRecord(store)) continue;

    const name = cleanString(
      store.name,
      200
    );

    if (name && isAmazonIndia(name)) {
      const label = cleanString(store.title, 1000) ?? title;
      sellers.push({
        store: "Amazon.in", title: label, url: amazonDestination(label, store.link),
        price: amazonPrice(store.extracted_price, store.price),
        totalPrice: amazonPrice(store.extracted_total_price, store.total_price),
        currency: "INR", inStock: null
      });
      continue;
    }
    if (!name || /amazon/i.test(name)) {
      continue;
    }

    const url = safeHttpsUrl(store.link);

    if (!url) continue;

    const seller: SellerOffer = {
      store: name,

      title:
        cleanString(store.title, 1000) ??
        title,

      price: safePrice(
        store.extracted_price,
        store.price
      ),

      currency: "INR",
      url,
      affiliateUrl: null,
      isAffiliate: false,

      logo: safeHttpsUrl(store.logo),

      shipping: cleanString(
        store.shipping,
        500
      ),

      totalPrice: safePrice(
        store.extracted_total_price,
        store.total_price
      ),

      inStock: null
    };

    if (isValidSellerOffer(seller)) {
      sellers.push(seller);
    }
  }

  sellers.sort(
    (a, b) =>
      (a.price ?? Infinity) -
      (b.price ?? Infinity)
  );

  const images: string[] = [];

  if (Array.isArray(product.images)) {

    for (const image of product.images.slice(0, 50)) {

      let url: string | null = null;

      if (typeof image === "string") {

        url = safeHttpsUrl(image);

      } else if (isRecord(image)) {

        url =
          safeHttpsUrl(image.link) ??
          safeHttpsUrl(image.thumbnail);
      }

      if (url) images.push(url);
    }
  }

  return {
    success: true,
    title,
    brand,

    images: Array.from(
      new Set(images)
    ),

    rating: safeRating(product.rating),

    reviewCount: safeReviewCount(
      product.reviews
    ),

    sellers,

    message: sellers.length
      ? "Compare listed seller prices. Verify variants and delivery charges before purchasing."
      : "No eligible seller offers are currently available."
  };
}
