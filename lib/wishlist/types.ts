export type SavedProduct = {
  id: string;
  product_id: string;
  retailer: string;
};

export function wishlistKey(
  retailer: string,
  productId: string
): string {
  return JSON.stringify([retailer, productId]);
}

export function isSavedProduct(
  value: unknown
): value is SavedProduct {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.product_id === "string" &&
    item.product_id.length > 0 &&
    typeof item.retailer === "string" &&
    item.retailer.length > 0
  );
}