import BackNav from "../../components/BackNav";
import "../../account.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "../../../lib/auth/require-user";
import { formatINR, orderLabels } from "../../../lib/giftcards/display";
import type { GiftcardOrder } from "../../../lib/giftcards/orders";

export const dynamic = "force-dynamic";

export default async function GiftcardOrders() {
  const auth = await requireUser();
  if (!auth) redirect("/login");
  const orders = await auth.db.prepare(`SELECT id, brand, pay_paise, state FROM giftcard_orders
    WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50
  `).bind(auth.userId).all<Pick<GiftcardOrder, "id" | "brand" | "pay_paise" | "state">>();
  return <main className="shell dashboard-page">
    <nav className="wishlist-nav" aria-label="Gift card orders navigation"><BackNav><Link href="/">ShopSplit</Link></BackNav><Link href="/gift-cards">Browse gift cards</Link></nav>
    <header className="dashboard-hero"><div className="dashboard-profile"><h1>My gift cards</h1><p>See payment, delivery, and rewards for your recent orders.</p></div></header>
    <section className="wallet-history"><h2>Recent orders</h2>
      {!orders.results.length ? <p>Your orders will appear here.</p> : <ul className="wallet-transactions">
        {orders.results.map(order => <li key={order.id}>
          <div><Link href={`/gift-cards/orders/${order.id}`}>{order.brand}</Link><span>{orderLabels[order.state]}</span></div>
          <strong>{formatINR(order.pay_paise)}</strong>
        </li>)}
      </ul>}
    </section>
  </main>;
}
