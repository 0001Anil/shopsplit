export const PRICE_TRACKING_LIMITS = {
  maxWatchesPerUser: 50,
  mutationsPerMinute: 20,
  mutationWindowMs: 60000,
  maxPrice: 100000000,
  maxBodyBytes: 50000,
} as const;

export function cleanText(
  value: unknown,
  maxLength: number
): string | null {
  if (typeof value !== "string") return null;

  const cleaned = value.trim();

  if (
    !cleaned ||
    cleaned.length > maxLength ||
    /[\x00-\x1F\x7F]/.test(cleaned)
  ) {
    return null;
  }

  return cleaned;
}

export function validPrice(
  value: unknown
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= PRICE_TRACKING_LIMITS.maxPrice
  );
}

export function validWatchId(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function validBoolean(
  value: unknown
): value is boolean {
  return typeof value === "boolean";
}

export function validCurrency(
  value: unknown
): value is "INR" {
  return value === "INR";
}