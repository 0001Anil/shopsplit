import type { EligibleDelivery } from "./delivery-eligibility";
import type { EmailPayload } from "./email-transport";

function cleanDisplayText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

export function buildPriceAlertEmail(
  sender: string,
  delivery: EligibleDelivery
): EmailPayload {

  if (
    typeof sender !== "string" ||
    !sender.trim() ||
    sender.length > 320 ||
    /[\r\n\u0000]/.test(sender)
  ) {
    throw new Error("Invalid email sender configuration.");
  }

  if (
    delivery.currency !== "INR" ||
    !Number.isFinite(delivery.observed_price) ||
    delivery.observed_price < 0 ||
    !Number.isFinite(delivery.target_price) ||
    delivery.target_price <= 0 ||
    delivery.observed_price > delivery.target_price ||
    !Number.isSafeInteger(delivery.observed_at) ||
    delivery.observed_at <= 0 ||
    delivery.observed_at > Date.now()
  ) {
    throw new Error("Invalid price alert data.");
  }

  const title =
    cleanDisplayText(delivery.title, 200) ||
    "Your tracked product";

  const retailer =
    cleanDisplayText(delivery.retailer, 100) ||
    "Listed retailer";

  const observedPrice = money(delivery.observed_price);
  const targetPrice = money(delivery.target_price);

  const difference = money(
    delivery.target_price - delivery.observed_price
  );

  const observedDate = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata"
  }).format(new Date(delivery.observed_at));

  const text = [
    "Hello,",
    "",
    "Good news! A recorded price for your tracked product has reached your target.",
    "",
    `Product: ${title}`,
    `Retailer: ${retailer}`,
    `Observed price: ${observedPrice}`,
    `Your target price: ${targetPrice}`,
    `Amount below your target: ${difference}`,
    `Price observed: ${observedDate} IST`,
    "",
    "View your price watchlist:",
    "https://shopsplit.in/price-tracking",
    "",
    "Prices, availability and delivery charges may change.",
    "Please verify the final price on the retailer's website before purchasing.",
    "",
    "ShopSplit records prices during eligible fresh shopping searches.",
    "This notification does not represent continuous price monitoring.",
    "",
    "You received this email because you enabled price alerts for this product.",
    "To disable notifications, visit your price watchlist and switch off email alerts.",
    "",
    "Manage notifications:",
    "https://shopsplit.in/price-tracking",
    "",
    "Happy shopping!",
    "Team ShopSplit",
    "support@shopsplit.in"
  ].join("\n");

  return {
    from: sender.trim(),
    to: [delivery.email],
    subject: `ShopSplit: Target price reached - ${observedPrice}`,
    text
  };
}