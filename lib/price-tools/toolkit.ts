const money = (n: number) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
type Tool = {
  title: string;
  hint: string;
  labels: string[];
  example: number[];
  run: (...values: number[]) => string;
};
const tools: Record<string, Tool> = {
  "emi-calculator": {
    title: "EMI calculator",
    hint: "Use the amount borrowed after your down payment. This assumes monthly payments and a fixed reducing balance rate. Fees are excluded.",
    labels: ["Amount borrowed (₹)", "Annual interest (%)", "Months"],
    example: [30000, 12, 12],
    run: (p, r, n) => {
      if (!Number.isInteger(n) || n < 1 || n > 600)
        return "Enter 1 to 600 whole months.";
      const i = r / 1200;
      const payment = i ? (p * i) / -Math.expm1(-n * Math.log1p(i)) : p / n;
      return (
        money(payment) +
        " a month · " +
        money(payment * n - p) +
        " interest · " +
        money(payment * n) +
        " total"
      );
    },
  },
  "gst-calculator": {
    title: "GST calculator",
    hint: "Enter the rate shown by your seller. Use the first result for a pre-tax quote and the second for a tax-inclusive sticker price.",
    labels: ["Amount (₹)", "GST (%)"],
    example: [1180, 18],
    run: (p, r) =>
      "Adding GST gives " +
      money(p * (1 + r / 100)) +
      ". If already included, the base is " +
      money(p / (1 + r / 100)) +
      " and tax is " +
      money((p * r) / (100 + r)) +
      ".",
  },
  "discount-calculator": {
    title: "Discount calculator",
    hint: "Enter the price before the offer. Subtract shipping separately from your savings when comparing stores.",
    labels: ["List price (₹)", "Discount (%)"],
    example: [2500, 15],
    run: (p, r) =>
      money(p * (1 - r / 100)) + " payable · save " + money((p * r) / 100),
  },
  "cashback-calculator": {
    title: "Cashback calculator",
    hint: "Use the eligible spend and remaining reward cap. For an uncapped offer, enter the purchase amount as the cap. Cashback arrives after payment.",
    labels: ["Eligible spend (₹)", "Cashback (%)", "Remaining cap (₹)"],
    example: [4000, 5, 150],
    run: (p, r, c) =>
      money(Math.min(c, (p * r) / 100)) +
      " cashback · " +
      money(p - Math.min(c, (p * r) / 100)) +
      " effective cost",
  },
  "credit-card-offer-calculator": {
    title: "Credit card offer calculator",
    hint: "Check the minimum eligible basket after coupons. Include processing charges and any tax on them in fees.",
    labels: [
      "Basket (₹)",
      "Instant discount (%)",
      "Cap (₹)",
      "Minimum spend (₹)",
      "Fees (₹)",
    ],
    example: [12000, 10, 1000, 10000, 199],
    run: (p, r, c, m, f) => {
      const net = (p >= m ? Math.min(c, (p * r) / 100) : 0) - f;
      return (
        (p < m ? "Below minimum. " : "") +
        money(p - net) +
        " payable · " +
        money(Math.abs(net)) +
        (net < 0 ? " extra cost" : " net savings")
      );
    },
  },
  "electricity-calculator": {
    title: "Electricity cost calculator",
    hint: "Use average input power in watts. For variable loads such as an AC, use measured average consumption. This estimate excludes fixed charges and tariff slabs.",
    labels: ["Power (W)", "Hours per day", "Rate per kWh (₹)", "Days"],
    example: [1200, 4, 8, 30],
    run: (w, h, r, d) =>
      h > 24 || !Number.isInteger(d) || !d
        ? "Check hours (0–24) and whole days."
        : ((w * h * d) / 1000).toFixed(2) +
          " kWh · " +
          money((w * h * d * r) / 1000),
  },
  "unit-price-calculator": {
    title: "Cost per unit calculator",
    hint: "Use the same unit for both packs. For example, compare 500 g with 750 g using 500 and 750. Include delivery in both prices.",
    labels: ["Pack A (₹)", "Units in A", "Pack B (₹)", "Units in B"],
    example: [150, 500, 210, 750],
    run: (a, x, b, y) =>
      !x || !y
        ? "Quantities must be positive."
        : "A " +
          money(a / x) +
          " vs B " +
          money(b / y) +
          " per unit · " +
          (a * y === b * x
            ? "Same cost"
            : a * y < b * x
              ? "A costs less"
              : "B costs less"),
  },
  "buy-now-or-wait": {
    title: "Buy now or wait?",
    hint: "Compare your final delivered price with your own target and a previous low for the same variant. This rule does not predict future sales.",
    labels: ["Today (₹)", "Your target (₹)", "Previous low (₹)"],
    example: [25999, 24000, 22999],
    run: (p, t, l) =>
      !p || !t || !l
        ? "Enter three positive prices."
        : (p <= t
            ? "Within target. Consider buying if you need it."
            : "Wait for a drop of " + money(p - t) + ".") +
          (p <= l
            ? " At or below the previous low."
            : " " + money(p - l) + " above the previous low."),
  },
};
export const calculators = tools;
export function calculate(tool: Tool, inputs: string[]) {
  const values = inputs.map(Number);
  if (
    inputs.length !== tool.labels.length ||
    inputs.some(
      (s, i) =>
        !s.trim() ||
        !Number.isFinite(values[i]) ||
        values[i] < 0 ||
        values[i] > (tool.labels[i].includes("%") ? 100 : 1e9),
    )
  )
    return "Fill in each field with a non-negative number. Percentages must be 0–100.";
  return tool.run(...values);
}
