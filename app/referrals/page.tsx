import BackNav from "../components/BackNav";
import "../account.css";
import Link from "next/link";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser } from "../../lib/auth/require-user";
import { getGiftcardPolicy } from "../../lib/giftcards/config";
import { getReferralCode } from "../../lib/giftcards/referrals";
import InviteLink from "./InviteLink";

export const metadata = { title: "Referral bonus | ShopSplit", robots: { index: false } };
export const dynamic = "force-dynamic";

async function load() {
  const auth = await requireUser();
  if (!auth) return null;
  const { db, userId } = auth;
  const { env } = await getCloudflareContext({ async: true });
  const secret = (env as CloudflareEnv & { SEARCH_IDENTITY_SECRET?: string }).SEARCH_IDENTITY_SECRET;
  const policy = await getGiftcardPolicy(db);
  const stats = await db.prepare(`SELECT
    COUNT(CASE WHEN kind='referral_verified' THEN 1 END) AS verified,
    COUNT(CASE WHEN kind='referral_purchase' THEN 1 END) AS purchases,
    COALESCE(SUM(points),0) AS earned
    FROM splitcoin_grants WHERE user_id=? AND reversed=0
      AND kind IN ('referral_verified','referral_purchase')`)
    .bind(userId).first<{ verified: number; purchases: number; earned: number }>();
  const code = policy.referral_coins && secret && secret.length >= 32
    ? await getReferralCode(db, userId) : null;
  return { stats, code, half: policy.referral_coins / 2 };
}

export default async function Referrals() {
  const data = await load().catch(() => undefined);
  return <main className="shell dashboard-page">
    <nav className="wishlist-nav" aria-label="Referral navigation">
      <BackNav><Link href="/">ShopSplit</Link></BackNav><Link href="/wallet">SplitCoins wallet</Link>
    </nav>
    <header className="dashboard-hero">
      <div className="dashboard-profile">
        <h1>Referral bonus</h1>
        <p>Invite friends to ShopSplit and track your SplitCoins.</p>
      </div>
    </header>
    {data?.stats && <section className="dashboard-stats" aria-label="Referral activity">
      {([["Verified friends", data.stats.verified], ["Qualifying purchases", data.stats.purchases],
        ["SplitCoins earned", data.stats.earned]] as const).map(([label, value]) =>
          <article className="dashboard-stat" key={label}>
            <h2 className="wallet-balance-label">{label}</h2><strong>{value.toLocaleString("en-IN")}</strong>
          </article>)}
    </section>}
    <section className="wallet-history">
      {data === undefined ? <p role="alert">Referrals are temporarily unavailable. <a href="/referrals">Try again</a></p>
        : data === null ? <><h2>View your referral rewards</h2><Link className="account-action" href="/login">Log in</Link></>
        : data.code ? <>
          <h2>Earn up to {data.half * 2} SplitCoins per friend</h2>
          <InviteLink code={data.code} />
        </> : <><h2>New referral bonuses are paused</h2><p>Your previous referral rewards are still tracked here.</p></>}
    </section>
    <section className="coin-options" aria-label="How referrals work">
      <article className="wallet-history"><span className="coin-tag">Step 1</span>
        <h2>Share your link</h2><p>When invitations are available, send your link to a friend who is new to ShopSplit.</p></article>
      <article className="wallet-history"><span className="coin-tag">Step 2</span>
        <h2>Account verification</h2><p>When your friend signs up through your link and verifies their email, you earn {data?.code ? data.half + " SplitCoins" : "half the bonus"}.</p></article>
      <article className="wallet-history"><span className="coin-tag">Step 3</span>
        <h2>First purchase</h2><p>Earn {data?.code ? data.half + " more SplitCoins" : "the other half"} after their first eligible gift card clears the reward hold.</p></article>
    </section>
    <p className="wishlist-disclaimer">Refunds may reverse rewards. SplitCoins redemption is coming soon.</p>
  </main>;
}
