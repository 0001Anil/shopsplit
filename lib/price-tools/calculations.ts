const maxPaise = 10_000_000_000;
const dayMs = 86_400_000;
const istOffsetMs = 19_800_000;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatPaise(paise: number) {
  return inr.format(paise / 100);
}

export function rupeesToPaise(amount: number) {
  if (!Number.isFinite(amount) || amount < 0 || amount > maxPaise / 100) return null;
  return Math.round(amount * 100);
}

export function parseRupees(value: string): number | null {
  const text = value.trim().replace(/^₹\s*/, "");
  if (!/^(?:\d{1,9}|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d?(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.replaceAll(",", "").split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(result) && result <= maxPaise ? result : null;
}

export function parsePercent(value: string) {
  const text = value.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return result <= 10_000 ? result : null;
}

export type Discount = {
  kind: "fixed" | "percent";
  value: number;
  minSpend: number;
  cap: number | null;
};

export type CheckoutScenario = {
  price: number;
  shipping: number;
  fees: number;
  coupon: Discount | null;
  bank: (Discount & { delivery: "instant" | "cashback" }) | null;
  canStack: boolean;
};

export type CheckoutOption = {
  id: "none" | "coupon" | "bank" | "combined";
  couponSavings: number;
  instantBankSavings: number;
  cashback: number;
  payNow: number;
  effective: number;
};

function discountAmount(offer: Discount, subtotal: number) {
  if (subtotal < offer.minSpend) return 0;
  const value = offer.kind === "fixed" ? offer.value : Math.floor(subtotal * offer.value / 10_000);
  return Math.min(subtotal, value, offer.cap ?? value);
}

export function calculateCheckoutOptions(checkout: CheckoutScenario): CheckoutOption[] {
  const { price, shipping, fees, coupon, bank, canStack } = checkout;
  const couponSavings = coupon ? discountAmount(coupon, price) : 0;
  const bankSavings = bank ? discountAmount(bank, price) : 0;
  const combinedBank = bank && canStack && couponSavings ? discountAmount(bank, price - couponSavings) : 0;

  function option(id: CheckoutOption["id"], couponValue: number, bankValue: number): CheckoutOption {
    const instantBankSavings = bank?.delivery === "instant" ? bankValue : 0;
    const cashback = bank?.delivery === "cashback" ? bankValue : 0;
    const payNow = price + shipping + fees - couponValue - instantBankSavings;
    return { id, couponSavings: couponValue, instantBankSavings, cashback, payNow, effective: payNow - cashback };
  }

  const results = [option("none", 0, 0)];
  if (couponSavings > 0) results.push(option("coupon", couponSavings, 0));
  if (bankSavings > 0) results.push(option("bank", 0, bankSavings));
  if (combinedBank > 0) results.push(option("combined", couponSavings, combinedBank));
  return results;
}

export type DailyPrice = { day: string; paise: number };
type HistoryComparison =
  | { daysObserved: number; median: null; low: null; difference?: undefined }
  | { daysObserved: number; median: number; low: number; difference: number };

export function indiaDate(timestamp: number) {
  return new Date(timestamp + istOffsetMs).toISOString().slice(0, 10);
}

function dateNumber(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : null;
}

export function isPriceDate(value: string) {
  return dateNumber(value) !== null;
}

export function compareWithHistory(current: number, previous: DailyPrice[], comparisonDay: string, days = 90): HistoryComparison {
  const today = dateNumber(comparisonDay);
  const dailyLow = new Map<string, number>();
  if (today === null) return { daysObserved: 0, median: null, low: null };
  for (const item of previous) {
    const date = dateNumber(item.day);
    if (date === null || date >= today || date < today - days * dayMs ||
      !Number.isSafeInteger(item.paise) || item.paise < 0 || item.paise > maxPaise) continue;
    dailyLow.set(item.day, Math.min(item.paise, dailyLow.get(item.day) ?? Infinity));
  }
  const prices = [...dailyLow.values()].sort((a, b) => a - b);
  const count = prices.length;
  if (count < 3) return { daysObserved: count, median: null, low: null };
  const median = Math.round((prices[Math.floor((count - 1) / 2)] + prices[Math.floor(count / 2)]) / 2);
  return { daysObserved: count, median, low: prices[0], difference: median - current };
}
