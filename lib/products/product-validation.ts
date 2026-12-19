import type { Product } from "./types";

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isNonEmptyString(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function isNullableString(
  value: unknown
): boolean {
  return value === null || typeof value === "string";
}

function isNullableBoolean(
  value: unknown
): boolean {
  return value === null || typeof value === "boolean";
}

function isNullablePrice(
  value: unknown
): boolean {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    )
  );
}

function isNullableRating(
  value: unknown
): boolean {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 5
    )
  );
}

function isNullableReviewCount(
  value: unknown
): boolean {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    )
  );
}

function isHttpsUrl(
  value: unknown
): boolean {
  if (typeof value !== "string") {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

function isNullableHttpsUrl(
  value: unknown
): boolean {
  return value === null || isHttpsUrl(value);
}

function isNullableTimestamp(
  value: unknown
): boolean {
  return (
    value === null ||
    (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value
    )
  );
}

export function isValidCachedProduct(
  value: unknown
): value is Product {

  if (!isRecord(value)) {
    return false;
  }

  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.title) ||
    !isNonEmptyString(value.store) ||
    value.currency !== "INR" ||
    !isNullablePrice(value.price) ||
    !isNullablePrice(value.originalPrice) ||
    !isNullableRating(value.rating) ||
    !isNullableReviewCount(value.reviewCount) ||
    !isNullableHttpsUrl(value.image) ||
    !isHttpsUrl(value.url) ||
    !isNullableString(value.brand) ||
    !isNullableString(value.category) ||
    !isNullableBoolean(value.inStock) ||
    !isNullableTimestamp(value.lastUpdated)
  ) {
    return false;
  }

  if (
    value.immersiveToken !== undefined &&
    (
      !isNonEmptyString(value.immersiveToken) ||
      value.immersiveToken.length > 20000
    )
  ) {
    return false;
  }

  if (
    value.affiliateUrl !== undefined &&
    !isNullableHttpsUrl(value.affiliateUrl)
  ) {
    return false;
  }

  if (
    value.isAffiliate !== undefined &&
    typeof value.isAffiliate !== "boolean"
  ) {
    return false;
  }

  if (
    value.isAffiliate === true &&
    !isHttpsUrl(value.affiliateUrl)
  ) {
    return false;
  }

  if (
    value.priceText !== undefined &&
    typeof value.priceText !== "string"
  ) {
    return false;
  }

  if (
    value.shipping !== undefined &&
    !isNullableString(value.shipping)
  ) {
    return false;
  }

  if (
    value.offers !== undefined &&
    (
      !Array.isArray(value.offers) ||
      !value.offers.every(
        offer => typeof offer === "string"
      )
    )
  ) {
    return false;
  }

  return true;
}

export function validateCachedProducts(
  value: unknown
): Product[] | null {

  if (!Array.isArray(value)) {
    return null;
  }

  const products = value.filter(
    isValidCachedProduct
  );

  return products.length > 0
    ? products
    : null;
}
