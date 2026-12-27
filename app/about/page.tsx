import BackNav from "../components/BackNav";
import Link from "next/link";
import AdSense from "../components/AdSense";

export const metadata = {
  title: "About ShopSplit | How to compare shopping offers",
  description: "Compare Indian retailer listings, check the price after fees and discounts, and report incorrect matches to ShopSplit.",
};

export default function About() {
  return (
    <main className="shell" style={{ maxWidth: 760, lineHeight: 1.65 }}>
      <AdSense />
      <nav className="nav"><BackNav><Link className="brand" href="/">ShopSplit</Link></BackNav><Link href="/price-tools">Price tools</Link></nav>
      <header className="hero">
        <p className="eyebrow">ABOUT SHOPSPLIT</p>
        <h1>Which offer costs less at checkout?</h1>
        <p>ShopSplit helps shoppers in India find products across retailers, compare offers and track prices. Here’s how to check a deal before you buy.</p>
      </header>
      <h2>Match the exact product</h2>
      <p>Search by model number and open both retailer listings. For a phone, check storage, RAM, condition and warranty. A photo can look identical for the 128 GB and 256 GB versions. For groceries, divide the delivered price by the total weight to compare packs.</p>
      <h2 id="offers">Count the discounts you qualify for</h2>
      <p>Suppose one store lists headphones at ₹2,499 with a 10% card discount capped at ₹150 and ₹49 delivery. Another charges ₹2,329 with free delivery.</p>
      <div style={{ background: "#f0ebfa", borderRadius: 16, padding: 20 }}>
        Store A · ₹2,499 − ₹150 + ₹49 = <strong>₹2,398</strong><br />
        Store B · ₹2,329 delivered = <strong>₹69 less</strong>
      </div>
      <p>Check your card type and minimum spend. If the reward arrives as cashback later, keep it separate from the amount due today. <Link href="/price-tools#checkout">Try your own figures in the calculator</Link>.</p>
      <h2>Check the price history</h2>
      <p>A ₹3,000 item marked down from ₹5,000 shows a 40% discount. If you saw it for ₹2,800 last week, today’s offer still costs ₹200 more. ShopSplit’s recorded prices are snapshots and may miss short sales. <Link href="/price-tools#discount">Compare a previous price</Link>.</p>
      <h2>How ShopSplit earns money</h2>
      <p>We may earn a commission when you buy through an affiliate link. Our results cover a selection of listings. Confirm stock, delivery to your PIN code, return terms and the final price on the retailer’s site.</p>
      <h2>Report a mismatch</h2>
      <p>Email <a href="mailto:support@shopsplit.in">support@shopsplit.in</a> with the search term, retailer link and what looked wrong. Leave out payment and account details.</p>
      <Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of service</Link>
    </main>
  );
}
