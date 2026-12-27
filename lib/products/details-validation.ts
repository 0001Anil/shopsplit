import type {
  ProductDetailsResponse,
  SellerOffer
} from "./types";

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
  return value === null ||
    typeof value === "string";
}

function isNullablePrice(
  value: unknown
): boolean {
  return value === null || (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function isNullableRating(
  value: unknown
): boolean {
  return value === null || (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 5
  );
}

function isNullableReviewCount(
  value: unknown
): boolean {
  return value === null || (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function isHttpsUrl(
  value: unknown
): value is string {
  if (
    typeof value !== "string" ||
    value.length > 16000
  ) {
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

export function isValidSellerOffer(
  value: unknown
): value is SellerOffer {

  if (!isRecord(value)) return false;

  if (
    !isNonEmptyString(value.store) ||
    !isNonEmptyString(value.title) ||
    !isNullablePrice(value.price) ||
    value.currency !== "INR" ||
    !isHttpsUrl(value.url)
  ) {
    return false;
  }

  if (/amazon/i.test(value.store)) {
    if (value.store !== "Amazon.in" || value.inStock != null ||
        new URL(value.url).hostname !== "www.amazon.in") return false;
  }

  if (
    value.affiliateUrl !== undefined &&
    value.affiliateUrl !== null &&
    !isHttpsUrl(value.affiliateUrl)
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
    value.logo !== undefined &&
    value.logo !== null &&
    !isHttpsUrl(value.logo)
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
    value.totalPrice !== undefined &&
    !isNullablePrice(value.totalPrice)
  ) {
    return false;
  }

  if (
    value.inStock !== undefined &&
    value.inStock !== null &&
    typeof value.inStock !== "boolean"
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

  if (
    value.retailerStatus !== undefined &&
    value.retailerStatus !== "domain_matched" &&
    value.retailerStatus !== "unverified"
  ) {
    return false;
  }

  return true;
}

export function validateCachedProductDetails(
  value: unknown
): ProductDetailsResponse | null {

  if (!isRecord(value)) return null;

  if (
    value.success !== true ||
    !isNonEmptyString(value.title) ||
    !Array.isArray(value.images) ||
    !Array.isArray(value.sellers) ||
    !isNullableRating(value.rating) ||
    !isNullableReviewCount(value.reviewCount)
  ) {
    return null;
  }

  if (
    value.brand !== undefined &&
    !isNullableString(value.brand)
  ) {
    return null;
  }

  if (
    value.message !== undefined &&
    typeof value.message !== "string"
  ) {
    return null;
  }

  const images = Array.from(
    new Set(value.images.filter(isHttpsUrl))
  );

  const sellers = value.sellers
    .filter(isValidSellerOffer)
    .map(seller => ({
      store: seller.store,
      title: seller.title,
      price: seller.price,
      currency: seller.currency,
      url: seller.url,
      logo: seller.logo,
      shipping: seller.shipping,
      totalPrice: seller.totalPrice,
      inStock: seller.inStock,
      offers: seller.offers,

      // Affiliate links and retailer status
      // must be resolved at response time.
      affiliateUrl: null,
      isAffiliate: false
    }));

  if (sellers.length === 0) {
    return null;
  }

  return {
    success: true,
    title: value.title,
    brand: typeof value.brand === "string"
      ? value.brand
      : null,
    images,
    rating: value.rating as number | null,
    reviewCount: value.reviewCount as number | null,
    sellers,
    message: typeof value.message === "string"
      ? value.message
      : undefined
  };
}
