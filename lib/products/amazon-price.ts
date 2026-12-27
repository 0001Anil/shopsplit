import { parseRupees } from "../price-tools/calculations";

// These shopping requests target India. Reject foreign currency and payment plans.
export function amazonPrice(extracted: unknown, formatted: unknown): number | null {
  const text = typeof formatted === "string" ? formatted.trim() : "";
  const paise = text ? parseRupees(text.replace(/^INR\s*/i, "")) : null;
  if (text && paise === null) return null;
  if (typeof extracted === "number") {
    if (!Number.isFinite(extracted) || extracted <= 0 || extracted > 100_000_000) return null;
    if (paise !== null && Math.round(extracted * 100) !== paise) return null;
    return extracted;
  }
  return paise ? paise / 100 : null;
}
