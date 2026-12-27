import BackNav from "../components/BackNav";
import type { Metadata } from "next";
import Link from "next/link";
import AdSense from "../components/AdSense";
import { calculators } from "../../lib/price-tools/toolkit";
import { parseRupees } from "../../lib/price-tools/calculations";
import CheckoutCalculator from "./CheckoutCalculator";
import DiscountChecker from "./DiscountChecker";
import "./price-tools.css";
import "./tool-design.css";

export const metadata: Metadata = {
  title: "Price Tools | ShopSplit",
  description:
    "Calculate your effective price, compare coupon and bank offers, and check today's price against previous prices.",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PriceToolsPage({ searchParams }: Props) {
  const { price, seller } = await searchParams;
  const initialPrice =
    typeof price === "string" && price.length < 25 ? parseRupees(price) : null;
  const initialSeller =
    typeof seller === "string" ? seller.trim().slice(0, 80) : "";

  return (
    <main className="price-tools-page">
      <AdSense />
      <header className="price-tools-header">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/price-tracking" prefetch={false}>
          Price watchlist
        </Link>
      </header>
      <div className="tool-intro">
        <span>SHOPPING CALCULATORS</span>
        <h1>What will you pay?</h1>
        <p>
          Compare checkout totals, check a discount or plan monthly payments.
        </p>
        <nav aria-label="Price tools" className="price-tools-nav">
          <a href="#checkout">Calculator &amp; offers</a>
          <a href="#discount">Discount checker</a>
          <Link href="/about#offers">Worked example</Link>
        </nav>
      </div>
      <section id="calculators" aria-label="Shopping calculators">
        <div className="tool-menu">
          {Object.entries(calculators).map(([slug, tool], i) => (
            <Link key={slug} href={"/tools/" + slug}>
              <span aria-hidden="true">
                {["₹", "GST", "%", "↩", "▤", "ϟ", "÷", "◷"][i]}
              </span>
              {tool.title}
              <b aria-hidden="true">↗</b>
            </Link>
          ))}
        </div>
      </section>
      <CheckoutCalculator
        initialPrice={initialPrice === null ? "" : String(initialPrice / 100)}
        seller={initialSeller}
      />
      <DiscountChecker
        initialPrice={initialPrice === null ? "" : String(initialPrice / 100)}
      />
    </main>
  );
}
