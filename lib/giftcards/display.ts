const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const formatINR = (paise: number) => rupees.format(paise / 100);

export const orderLabels = {
  awaiting_payment: "Awaiting payment", paid: "Payment received", issuing: "Preparing gift card",
  delivered: "Gift card sent", cancelled: "Checkout expired or cancelled", review: "Under review", refunded: "Refunded",
} as const;
