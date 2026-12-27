import BackNav from "../../components/BackNav";
import "../../account.css";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser } from "../../../lib/auth/require-user";
import { getGiftcardPolicy, giftcardConfig } from "../../../lib/giftcards/config";
import { formatINR, orderLabels } from "../../../lib/giftcards/display";
import type { GiftcardOrder } from "../../../lib/giftcards/orders";

export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  saved: "Change saved. Pending reconciliations run on the next scheduled cycle.",
  invalid: "The change could not be saved. Check the fields and try again.",
  credentials: "Configure the supplier and payment integration before opening checkout.",
  approval: "Confirm your supplier and payment gateway approvals before opening checkout.",
  "refund-unverified": "The full payment refund and supplier cancellation could not both be confirmed. No coins were restored.",
};

export default async function AdminGiftcards({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const auth = await requireUser();
  if (!auth) redirect("/login");
  if (!auth.isAdmin) notFound();
  const { env } = await getCloudflareContext({ async: true });
  const [policy, catalog, orders, params] = await Promise.all([
    getGiftcardPolicy(auth.db),
    auth.db.prepare(`SELECT id, brand, supplier_id, face_paise, enabled FROM giftcard_products
      ORDER BY brand, face_paise LIMIT 100
    `).all<{ id: string; brand: string; supplier_id: number; face_paise: number; enabled: number }>(),
    auth.db.prepare(`SELECT id, brand, email, pay_paise, state, review_reason, supplier_order_id, payment_id, mode
      FROM giftcard_orders ORDER BY CASE WHEN state = 'review' THEN 0 ELSE 1 END, created_at DESC LIMIT 40
    `).all<Pick<GiftcardOrder, "id" | "brand" | "email" | "pay_paise" | "state" | "review_reason" | "supplier_order_id" | "payment_id" | "mode">>(),
    searchParams,
  ]);
  const result = typeof params.result === "string" && Object.hasOwn(messages, params.result) ? params.result : null;
  const config = giftcardConfig(env);

  return <main className="shell dashboard-page">
    <nav className="wishlist-nav" aria-label="Gift card admin navigation"><BackNav><Link href="/admin">Administration</Link></BackNav><Link href="/gift-cards">Gift card shop</Link></nav>
    <header className="dashboard-hero"><div className="dashboard-profile"><h1>Gift cards and SplitCoins</h1><p>Manage the catalog, reward rates, and order exceptions.</p></div></header>
    {result && <p className="settings-feedback" role={result === "saved" ? "status" : "alert"}>{messages[result]}</p>}

    <section className="wallet-history settings-panel">
      <h2>Checkout and reward rules</h2>
      <p>Redemption is coming soon. Saved redemption rates do not enable checkout discounts.</p>
      <p>{config ? `Payment and supplier credentials configured (${config.mode}).` : "Payment and supplier credentials are missing. Checkout is closed."}</p>
      <form action="/api/admin/gift-cards" method="post" className="gift-admin-form">
        <input type="hidden" name="action" value="policy" />
        <label>Coins earned per ₹100 actually paid<input required type="number" name="earn" min="0" max="10000" defaultValue={policy.earn_per_100} /></label>
        <label>Redemption value in paise per coin<input required type="number" name="redeem" min="0" max="10000" defaultValue={policy.redeem_paise} /></label>
        <label>Maximum percentage payable in coins<input required type="number" name="percent" min="0" max="90" defaultValue={policy.redeem_percent} /></label>
        <label>Days to hold purchase rewards after delivery<input required type="number" name="hold" min="1" max="90" defaultValue={policy.hold_days} /></label>
        <label>One-time verified-account bonus<input required type="number" name="welcome" min="0" max="10000" defaultValue={policy.welcome_coins} /></label>
        <label>Total referral bonus (even number)<input required type="number" name="referral" min="0" max="10000" step="2" defaultValue={policy.referral_coins} /></label>
        <p>Use zero to disable a reward. Referral coins are split equally between verified signup and the referred account’s first eligible gift card purchase.</p>
        <label className="settings-checkbox"><input type="checkbox" name="enabled" value="1" defaultChecked={policy.sales_enabled === 1} /> Accept new gift card orders</label>
        <label className="settings-checkbox"><input type="checkbox" name="approved" value="1" /> Confirm supplier resale and payment gateway approvals for checkout</label>
        <div><button className="account-action" type="submit">Save rules</button></div>
      </form>
    </section>

    <section className="wallet-history settings-panel">
      <h2>Approved gift card catalog</h2>
      <p>Add only products approved for resale on ShopSplit. The supplier product ID and denomination must match the approved catalog.</p>
      <form action="/api/admin/gift-cards" method="post" className="gift-admin-form">
        <input type="hidden" name="action" value="product" />
        <label>Brand<input name="brand" required maxLength={80} /></label>
        <label>Xoxoday product ID<input name="supplier" required type="number" min="1" max="2147483647" /></label>
        <label>Denomination in rupees<input name="rupees" required type="number" min="1" max="10000" /></label>
        <label>Brand voucher terms URL<input name="terms" required type="url" maxLength={800} /></label>
        <label className="settings-checkbox"><input type="checkbox" name="enabled" value="1" /> List this denomination</label>
        <div><button className="account-action" type="submit">Save denomination</button></div>
      </form>
      {catalog.results.length > 0 && <ul className="wallet-transactions">
        {catalog.results.map(item => <li key={item.id}><div><strong>{item.brand} · {formatINR(item.face_paise)}</strong><span>Supplier product {item.supplier_id} · {item.enabled ? "Listed" : "Hidden"}</span></div>
          <form action="/api/admin/gift-cards" method="post"><input type="hidden" name="action" value="product-state" /><input type="hidden" name="id" value={item.id} /><input type="hidden" name="enabled" value={item.enabled ? "0" : "1"} /><button className="account-action" type="submit">{item.enabled ? "Hide" : "List"}</button></form>
        </li>)}
      </ul>}
    </section>

    <section className="wallet-history">
      <h2>Recent gift card orders</h2>
      {!orders.results.length ? <p>No orders yet.</p> : <ul className="admin-members">
        {orders.results.map(order => <li key={order.id}>
          <div className="admin-member-info"><strong>{order.brand} · {formatINR(order.pay_paise)}</strong><span>{order.email} · {orderLabels[order.state]} · {order.mode}</span><small>{order.id}</small>
            {order.payment_id && <small>Razorpay: {order.payment_id}</small>}
            {order.supplier_order_id && <small>Supplier order: {order.supplier_order_id}</small>}
            {order.review_reason && <small>{order.review_reason}</small>}
          </div>
          <form action="/api/admin/gift-cards" method="post"><input type="hidden" name="id" value={order.id} />
            {!["refunded", "cancelled", "review"].includes(order.state) && <button className="account-action" type="submit" name="action" value="recheck">Queue status check</button>}
            {["review", "refunded"].includes(order.state) && <button className="account-action" type="submit" name="action" value="refund">Verify refund and restore coins</button>}
          </form>
        </li>)}
      </ul>}
    </section>
  </main>;
}
