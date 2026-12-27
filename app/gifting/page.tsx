import BackNav from "../components/BackNav";
import Link from "next/link";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { categories, categoryLink, rewardRate, type Bindings } from "../../lib/affiliate/igp";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gifting with IGP | ShopSplit" };

async function bindings(): Promise<Bindings> {
  try {
    return (await getCloudflareContext({ async: true })).env as unknown as Bindings;
  } catch {
    return {};
  }
}

export default async function Gifting() {
  const env = await bindings();
  const live = categories.some(([key]) => categoryLink(env, key));
  const rate = live && rewardRate(env);
  return (
    <main className={`shell ${styles.page}`}>
      <nav className="nav">
        <BackNav><Link className="brand" href="/">ShopSplit<span className="dot">.</span></Link></BackNav>
        <Link className="shop-nav-wallet" href="/wallet" prefetch={false}>SplitCoins wallet</Link>
      </nav>
      <header className={`hero ${styles.banner}`}>
        <p className="eyebrow">IGP GIFT GUIDE · INDIA</p>
        <h1>Make their day</h1>
        <p>{live ? "Choose a collection to shop on the IGP website." : "Explore gift ideas while we set up shopping links."}</p>
      </header>
      <h2>Browse by category</h2>
      <p>{live && "ShopSplit may earn a commission on purchases through these links. "}
        {rate ? `Sign in before shopping to earn ${rate / 100} SplitCoins per ₹1 of ShopSplit commission, rounded down per transaction. Coins appear as pending once Cuelinks reports the commission. They become available when IGP approves it. No cash payout.`
          : "IGP orders currently earn no SplitCoins or cashback."}</p>
      {rate ? <p>SplitCoin redemption is not yet available.</p> : null}
      {live && <details>
        <summary>Shopping and tracking terms</summary>
        <p>For personal orders in India. Complete checkout within one day of clicking.
          Use only generic codes shown on IGP or codes supplied by Cuelinks.
          Bulk orders and resale are excluded. {rate ? "We share a random click ID with Cuelinks to match purchases. Untracked or rejected purchases earn no coins. Reversals may reduce your balance." : ""}
          {" "}<Link href="/privacy">Privacy policy</Link></p>
      </details>}
      <div className={styles.grid}>
        {categories.map(([key, name, ideas, icon, background]) => {
          const href = categoryLink(env, key);
          return (
            <article key={key} style={{ background }}>
              <span aria-hidden="true">{icon}</span>
              <h3>{name}</h3>
              <p>{ideas}</p>
              {href && rate ? (
                <form method="post" action="/api/gifting">
                  <button name="category" value={key} aria-label={`Shop ${name} on IGP`}>Shop on IGP →</button>
                </form>
              ) : href ? (
                <a href={href} target="_blank" rel="sponsored noopener"
                  aria-label={`Shop ${name} on IGP (opens in a new tab)`}>Shop on IGP ↗</a>
              ) : <small>Shopping link unavailable</small>}
            </article>
          );
        })}
      </div>
      <p>Prefer to let them choose? <Link href="/gift-cards" prefetch={false}>Browse ShopSplit gift cards →</Link></p>
    </main>
  );
}
