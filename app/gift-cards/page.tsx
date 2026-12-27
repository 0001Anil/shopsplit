import BackNav from "../components/BackNav";
import "../account.css";
import type { Metadata } from "next";
import Link from "next/link";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser } from "../../lib/auth/require-user";
import { getGiftcardPolicy, giftcardConfig } from "../../lib/giftcards/config";
import { formatINR } from "../../lib/giftcards/display";
import { getCoinBalance } from "../../lib/giftcards/orders";
import Checkout from "./Checkout";

export const metadata: Metadata = { title: "Digital Gift Cards | ShopSplit" };
export const dynamic = "force-dynamic";

export default async function GiftCardsPage() {
  const { env } = await getCloudflareContext({ async: true });
  const [auth, policy, products] = await Promise.all([
    requireUser(), getGiftcardPolicy(env.DB),
    env.DB.prepare(`SELECT id, brand, face_paise, terms_url FROM giftcard_products
      WHERE enabled = 1 ORDER BY brand, face_paise LIMIT 100
    `).all<{ id: string; brand: string; face_paise: number; terms_url: string }>(),
  ]);
  const config = giftcardConfig(env);
  const enabled = Boolean(config && policy.sales_enabled && (config.mode === "live" || auth?.isAdmin));
  const balance = auth && enabled ? await getCoinBalance(env.DB, auth.userId) : 0;

  return (
    <main className="shell dashboard-page">
      <nav className="wishlist-nav" aria-label="Gift card navigation">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/gift-cards/orders">My gift cards</Link>
      </nav>
      <header className="dashboard-hero"><div className="dashboard-profile">
        <h1>Digital gift cards</h1>
        <p>Choose a brand and denomination. Eligible purchases earn SplitCoins after delivery.</p>
      </div></header>
      {config?.mode === "test" && auth?.isAdmin && <p role="status">Test mode · sandbox payments and gift cards only.</p>}
      {!enabled || !products.results.length ? <section className="wallet-history">
        <h2>{enabled ? "No gift cards available" : "Gift cards are not on sale yet"}</h2>
        <p>Checkout will open when approved brands are available.</p>
        <Link href="/wallet" className="account-action">View SplitCoins wallet</Link>
      </section> : <section className="gift-card-grid" aria-label="Available gift cards">
        {products.results.map(product => <article className="wallet-history gift-product" key={product.id}>
          <h2>{product.brand}</h2><p className="gift-denomination">{formatINR(product.face_paise)}</p>
          {auth ? <Checkout product={product} balance={balance} policy={policy} />
            : <Link className="account-action" href="/login">Log in to buy</Link>}
        </article>)}
      </section>}
      {enabled && <p className="wishlist-disclaimer">The supplier emails digital gift cards to your verified ShopSplit address. Check the brand’s terms before paying.</p>}
    </main>
  );
}
