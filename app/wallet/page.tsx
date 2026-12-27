import BackNav from "../components/BackNav";
import "../account.css";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../lib/auth/require-user";
import { getGiftcardPolicy } from "../../lib/giftcards/config";

export const metadata: Metadata = {
  title: "SplitCoins Wallet | ShopSplit",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Wallet = {
  available_points: number;
  pending_points: number;
  redeemed_points: number;
};

type Transaction = {
  id: string;
  store: string;
  points: number;
  status: "pending" | "approved" | "rejected" | "returned" | "applied";
  created_at: string | null;
  direction: "credit" | "debit";
};

const numberFormat = new Intl.NumberFormat("en-IN");
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function formatDate(value: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? `${value.replace(" ", "T")}Z`
    : value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormat.format(date);
}

async function loadWallet() {
  try {
    const auth = await requireUser();
    if (!auth) return { status: "guest" } as const;

    const [balances, history] = await auth.db.batch<Wallet | Transaction>([
      auth.db.prepare(`
        SELECT available_points, pending_points, redeemed_points
        FROM wallets
        WHERE user_id = ?
      `).bind(auth.userId),
      auth.db.prepare(`SELECT * FROM (
        SELECT id, store, points, status, created_at, 'credit' AS direction
          FROM reward_transactions WHERE user_id = ?
        UNION ALL
        SELECT kind || reference_id,
          CASE kind WHEN 'welcome' THEN 'Verified-account bonus'
            WHEN 'referral_verified' THEN 'Referral · verified signup' ELSE 'Referral · gift card purchase' END,
          points, CASE WHEN reversed = 1 THEN 'rejected' ELSE 'approved' END,
          datetime(created_at, 'unixepoch'), 'credit'
          FROM splitcoin_grants WHERE user_id = ?
        UNION ALL
        SELECT id || ':earn', brand || ' gift card reward', coins_earned,
          CASE reward_state WHEN 'earned' THEN 'approved' WHEN 'reversed' THEN 'rejected' ELSE 'pending' END,
          datetime(created_at, 'unixepoch'), 'credit'
          FROM giftcard_orders WHERE user_id = ? AND reward_state <> 'none' AND coins_earned > 0
        UNION ALL
        SELECT id || ':redeem', brand || ' gift card discount', coins_used,
          CASE WHEN coins_returned = 1 THEN 'returned' WHEN release_at IS NOT NULL THEN 'applied' ELSE 'pending' END,
          datetime(created_at, 'unixepoch'), 'debit'
          FROM giftcard_orders WHERE user_id = ? AND coins_used > 0
      ) ORDER BY created_at DESC, id DESC LIMIT 50`).bind(auth.userId, auth.userId, auth.userId, auth.userId),
    ]);

    const wallet = balances.results[0] as Wallet | undefined;
    if (!wallet) return { status: "error" } as const;

    const policy = await getGiftcardPolicy(auth.db);
    const debt = await auth.db.prepare("SELECT points FROM splitcoin_debts WHERE user_id = ?")
      .bind(auth.userId).first<number>("points") ?? 0;
    return { status: "ready", wallet, transactions: history.results as Transaction[], policy, debt } as const;
  } catch {
    return { status: "error" } as const;
  }
}

export default async function WalletPage() {
  const result = await loadWallet();

  return (
    <main className="shell dashboard-page">
      <nav className="wishlist-nav" aria-label="Wallet navigation">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href={result.status === "ready" ? "/dashboard" : "/"}>
          {result.status === "ready" ? "Dashboard" : "Continue shopping"}
        </Link>
      </nav>

      <header className="dashboard-hero">
        <div className="dashboard-profile">
          <h1>SplitCoins wallet</h1>
          <p>Track your points and reward activity.</p>
        </div>
      </header>

      {result.status === "guest" && (
        <section className="wallet-history">
          <h2>Log in to view your wallet</h2>
          <p>Explore <Link href="/referrals">referral bonuses</Link> and track your rewards. Redemption is coming soon.</p>
          <Link className="account-action" href="/login">Log in</Link>
        </section>
      )}

      {result.status === "error" && (
        <section className="wallet-history" role="alert">
          <h2>Wallet temporarily unavailable</h2>
          <p>Please try again in a moment.</p>
          <a className="account-action" href="/wallet">Try again</a>
        </section>
      )}

      {result.status === "ready" && (
        <>
          <section className="dashboard-stats" aria-label="SplitCoins balances">
            {([
              ["Available", result.wallet.available_points],
              ["Pending", result.wallet.pending_points],
              ["Redeemed", result.wallet.redeemed_points],
            ] as const).map(([label, points]) => (
              <article className="dashboard-stat" key={label}>
                <h2 className="wallet-balance-label">{label}</h2>
                <strong>{numberFormat.format(points)}</strong>
                <p>SplitCoins</p>
              </article>
            ))}
          </section>

          <section className="coin-options" aria-label="SplitCoins options">
            <article className="wallet-history">
              <span className="coin-tag">Invite friends</span>
              <h2>Referral bonus</h2>
              <p>{result.policy.referral_coins ? `Earn up to ${result.policy.referral_coins} SplitCoins per eligible friend.` : "See your referral activity and bonus availability."}</p>
              <Link className="account-action" href="/referrals" prefetch={false}>View referrals</Link>
            </article>
            <article className="wallet-history">
              <span className="coin-tag">Coming soon</span>
              <h2>Redeem SplitCoins</h2>
              <p>Keep collecting coins while we prepare redemption options.</p>
              <button className="account-action" disabled>Redeem</button>
            </article>
          </section>
          {result.debt > 0 && <p>Future rewards first cover {result.debt} SplitCoins from reversed rewards.</p>}
          <section className="wallet-history" aria-labelledby="wallet-history-title">
            <h2 id="wallet-history-title">Reward activity</h2>
            {result.transactions.length ? (
              <>
                <p>Showing up to 50 recent transactions.</p>
                <ul className="wallet-transactions">
                  {result.transactions.map(transaction => (
                    <li key={transaction.id}>
                      <div>
                        <strong>{transaction.store}</strong>
                        <span>{formatDate(transaction.created_at)}</span>
                      </div>
                      <strong>{transaction.direction === "debit" ? "−" : "+"}{numberFormat.format(transaction.points)} points</strong>
                      <span className="wallet-status" data-status={transaction.status}>
                        {transaction.store === "IGP" && transaction.status === "approved" ? "confirmed" : transaction.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p>Your bonuses, purchase rewards, and redemptions will appear here.</p>}
          </section>
          <section className="wallet-history">
            <h2>IGP purchase tracking</h2>
            <p>Tracked IGP rewards show as pending until IGP approves the commission.
              Only confirmed coins count toward your available balance. Rejected orders earn no coins.</p>
            <a className="account-action" href="/wallet">Refresh wallet</a>
          </section>
          <section className="wallet-history">
            <h2>Gift card rewards</h2>
            <p>Eligible purchases earn coins after delivery and the reward hold period.</p>
            <Link className="account-action" href="/gift-cards">Browse gift cards</Link>
          </section>
        </>
      )}

      <p className="wishlist-disclaimer">SplitCoins cannot be transferred or withdrawn as cash.</p>
    </main>
  );
}
