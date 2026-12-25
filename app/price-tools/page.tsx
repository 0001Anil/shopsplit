import type { Metadata } from "next";
import Link from "next/link";
import { parseRupees } from "../../lib/price-tools/calculations";
import CheckoutCalculator from "./CheckoutCalculator";
import DiscountChecker from "./DiscountChecker";
import "./price-tools.css";

export const metadata: Metadata = {
  title: "Price Tools | ShopSplit",
  description: "Calculate your effective price, compare coupon and bank offers, and check today's price against previous prices.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PriceToolsPage({ searchParams }: Props) {
  const { price, seller } = await searchParams;
  const initialPrice = typeof price === "string" && price.length < 25 ? parseRupees(price) : null;
  const initialSeller = typeof seller === "string" ? seller.trim().slice(0, 80) : "";

  return (
    <main className="price-tools-page">
      <header className="price-tools-header">
        <Link href="/">ShopSplit</Link>
        <Link href="/price-tracking" prefetch={false}>Price watchlist</Link>
      </header>
      <h1>Price tools</h1>
      <p>Compare checkout costs and see how today’s price stacks up against previous prices.</p>
      <nav aria-label="Price tools" className="price-tools-nav">
        <a href="#checkout">Calculator &amp; offers</a>
        <a href="#discount">Discount checker</a>
      </nav>
      <CheckoutCalculator initialPrice={initialPrice === null ? "" : String(initialPrice / 100)} seller={initialSeller} />
      <DiscountChecker initialPrice={initialPrice === null ? "" : String(initialPrice / 100)} />
    </main>
  );
}
