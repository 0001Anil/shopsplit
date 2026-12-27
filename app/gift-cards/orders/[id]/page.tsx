import BackNav from "../../../components/BackNav";
import "../../../account.css";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "../../../../lib/auth/require-user";
import { formatINR, orderLabels } from "../../../../lib/giftcards/display";
import { epoch, getOrder, orderIdPattern } from "../../../../lib/giftcards/orders";
import Checkout from "../../Checkout";

export const dynamic = "force-dynamic";

export default async function GiftcardOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) redirect("/login");
  const { id } = await params;
  if (!orderIdPattern.test(id)) notFound();
  const order = await getOrder(auth.db, id);
  if (!order || order.user_id !== auth.userId) notFound();

  return <main className="shell dashboard-page settings-page">
    <nav className="wishlist-nav" aria-label="Order navigation"><BackNav><Link href="/">ShopSplit</Link></BackNav><Link href="/gift-cards/orders">My gift cards</Link></nav>
    <header className="dashboard-hero"><div className="dashboard-profile"><h1>{order.brand} gift card</h1><p>{orderLabels[order.state]}</p></div></header>
    <section className="wallet-history">
      <h2>Order details</h2>
      <dl className="admin-services">
        <div><dt>Order reference</dt><dd>{order.id}</dd></div>
        <div><dt>Gift card value</dt><dd>{formatINR(order.face_paise)}</dd></div>
        <div><dt>Payment amount</dt><dd>{formatINR(order.pay_paise)}</dd></div>
        <div><dt>SplitCoins applied</dt><dd>{order.coins_used}</dd></div>
        <div><dt>Purchase reward</dt><dd>{order.coins_earned} coins · {order.reward_state === "none" ? "awaiting delivery" : order.reward_state}</dd></div>
        <div><dt>Delivery email</dt><dd>{order.email}</dd></div>
      </dl>
      {order.state === "awaiting_payment" && order.expires_at > epoch() && <Checkout orderId={order.id} />}
      {["awaiting_payment", "paid", "issuing"].includes(order.state) && <p>Already paid? <a href={`/gift-cards/orders/${order.id}`}>Refresh order status</a> after a few minutes.</p>}
      {["delivered", "review", "refunded"].includes(order.state) && <p>For delivery or refund help, <a href="mailto:support@shopsplit.in">contact ShopSplit support</a> with your order reference.</p>}
    </section>
  </main>;
}
