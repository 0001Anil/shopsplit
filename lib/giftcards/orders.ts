import { getGiftcardPolicy, quoteGiftcard, type ProviderConfig } from "./config";
import { createProviders, isRazorpayCheckout, ProviderError, type PaymentLink } from "./providers";

export type GiftcardOrder = {
  id: string; user_id: string; request_id: string; product_id: string; supplier_id: number;
  brand: string; email: string; face_paise: number; pay_paise: number; coins_used: number;
  coins_earned: number; hold_days: number; mode: "test" | "live"; link_id: string | null;
  state: "awaiting_payment" | "paid" | "issuing" | "delivered" | "cancelled" | "review" | "refunded";
  reward_state: "none" | "pending" | "earned" | "reversed";
  checkout_url: string | null; payment_id: string | null; supplier_order_id: string | null;
  issuance_started: number; coins_returned: number; expires_at: number; release_at: number | null; next_check: number;
  review_reason: string | null; created_at: number;
};

export const epoch = () => Math.floor(Date.now() / 1000);
export const orderIdPattern = /^[a-f0-9-]{36}$/i;

export class OrderError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getOrder(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM giftcard_orders WHERE id = ?").bind(id).first<GiftcardOrder>();
}

export async function getCoinBalance(db: D1Database, id: string) {
  return await db.prepare(`SELECT CASE WHEN COALESCE(d.points, 0) > 0 THEN 0 ELSE w.available_points END AS coins
    FROM wallets w LEFT JOIN splitcoin_debts d ON d.user_id = w.user_id WHERE w.user_id = ?
  `).bind(id).first<number>("coins") ?? 0;
}

export async function placeGiftcardOrder(db: D1Database, userId: string, config: ProviderConfig, input: {
  requestId: string; productId: string; useCoins: boolean; due: number; used: number; earned: number; termsUrl: string;
}) {
  const previous = await db.prepare("SELECT * FROM giftcard_orders WHERE user_id = ? AND request_id = ?")
    .bind(userId, input.requestId).first<GiftcardOrder>();
  if (previous) {
    if (previous.product_id !== input.productId || previous.coins_used !== input.used || previous.pay_paise !== input.due || previous.mode !== config.mode) {
      throw new OrderError(409, "This checkout already exists. Open your gift card orders.");
    }
    return previous;
  }

  if (input.useCoins || input.used !== 0) {
    throw new OrderError(409, "SplitCoins redemption is coming soon.");
  }
  const [policy, product, balance] = await Promise.all([
    getGiftcardPolicy(db),
    db.prepare("SELECT face_paise FROM giftcard_products WHERE id = ? AND enabled = 1")
      .bind(input.productId).first<number>("face_paise"),
    getCoinBalance(db, userId),
  ]);
  if (!policy.sales_enabled) throw new OrderError(503, "Gift card checkout is paused.");
  if (product == null) throw new OrderError(404, "This gift card is no longer offered.");
  const quote = quoteGiftcard(product, balance, input.useCoins, policy);
  if (quote.due !== input.due || quote.used !== input.used || quote.earned !== input.earned) {
    throw new OrderError(409, "The quote changed. Refresh the catalog before paying.");
  }
  const now = epoch();
  const id = crypto.randomUUID();
  let order: GiftcardOrder | null;
  try {
    order = await db.prepare(`
      INSERT INTO giftcard_orders (
        id, user_id, request_id, product_id, supplier_id, brand, email, face_paise, terms_url,
        pay_paise, coins_used, coins_earned, hold_days, mode, expires_at, next_check
      )
      SELECT ?, u.id, ?, p.id, p.supplier_id, p.brand, u.email, p.face_paise, p.terms_url, ?, ?, ?, ?, ?, ?, ?
      FROM giftcard_products p JOIN users u ON u.id = ? AND u.email_verified = 1
      WHERE p.id = ? AND p.enabled = 1 AND p.face_paise = ? AND p.terms_url = ?
        AND (SELECT id FROM giftcard_policy ORDER BY id DESC LIMIT 1) = ?
        AND (SELECT COUNT(*) FROM giftcard_orders WHERE user_id = u.id AND mode = ?
             AND state = 'awaiting_payment') < 3
        AND COALESCE((SELECT active FROM admin_actions WHERE kind = 'account_suspended'
            AND target_user_id = u.id ORDER BY id DESC LIMIT 1), 0) = 0
      ON CONFLICT(user_id, request_id) DO NOTHING RETURNING *
    `).bind(id, input.requestId, quote.due, quote.used, quote.earned, policy.hold_days, config.mode,
      now + 1800, now, userId, input.productId, product, input.termsUrl, policy.id, config.mode).first<GiftcardOrder>();
  } catch (error) {
    if (error instanceof Error && error.message.includes("Insufficient SplitCoins")) {
      throw new OrderError(409, "Your balance changed. Refresh the catalog before paying.");
    }
    throw error;
  }
  if (!order) {
    const retry = await db.prepare("SELECT * FROM giftcard_orders WHERE user_id = ? AND request_id = ?")
      .bind(userId, input.requestId).first<GiftcardOrder>();
    if (retry && retry.product_id === input.productId && retry.pay_paise === input.due &&
      retry.coins_used === input.used && retry.mode === config.mode) return retry;
    throw new OrderError(409, "Checkout could not be reserved. Review your open orders or refresh the catalog.");
  }
  return order;
}

function linkMatches(order: GiftcardOrder, link: PaymentLink) {
  return link.reference_id === order.id && link.currency === "INR" && link.amount === order.pay_paise &&
    /^plink_[a-zA-Z0-9]+$/.test(link.id) && (!order.link_id || order.link_id === link.id);
}

export async function getCheckout(db: D1Database, order: GiftcardOrder, config: ProviderConfig, origin: string, fetcher = fetch) {
  if (order.mode !== config.mode || order.state !== "awaiting_payment" || order.expires_at <= epoch()) return null;
  if (order.checkout_url && isRazorpayCheckout(order.checkout_url)) return order.checkout_url;
  const api = createProviders(config, fetcher);
  let link = await api.findLink(order.id);
  if (!link) {
    try {
      link = await api.createLink(order.id, order.pay_paise, order.expires_at,
        `${origin}/gift-cards/orders/${order.id}`);
    } catch (error) {
      link = await api.findLink(order.id);
      if (!link) throw error;
    }
  }
  if (!linkMatches(order, link) || !isRazorpayCheckout(link.short_url)) throw new ProviderError("Razorpay", 502);
  const saved = await db.prepare(`UPDATE giftcard_orders SET link_id = ?, checkout_url = ?
    WHERE id = ? AND state = 'awaiting_payment' AND (link_id IS NULL OR link_id = ?) RETURNING id
  `).bind(link.id, link.short_url, order.id, link.id).first();
  return saved && link.status === "created" ? link.short_url : null;
}

export async function markPaymentIssue(db: D1Database, order: GiftcardOrder, reason: string, fullRefund = false) {
  const next = fullRefund ? "refunded" : "review";
  await db.prepare(`UPDATE giftcard_orders SET state = ?, review_reason = ?,
    coins_returned = CASE WHEN ? = 1 AND issuance_started = 0 THEN 1 ELSE coins_returned END,
    reward_state = CASE WHEN reward_state IN ('pending','earned') THEN 'reversed' ELSE reward_state END
    WHERE id = ? AND state NOT IN ('cancelled','refunded')
  `).bind(next, reason, Number(fullRefund), order.id).run();
}

export async function reconcileOrder(db: D1Database, loaded: GiftcardOrder, config: ProviderConfig, fetcher = fetch) {
  if (loaded.mode !== config.mode || ["cancelled", "refunded"].includes(loaded.state)) return;
  const now = epoch();
  const order = await db.prepare(`UPDATE giftcard_orders SET next_check = ?, checked_at = ?
    WHERE id = ? AND mode = ? AND next_check <= ? AND state NOT IN ('cancelled','refunded') RETURNING *
  `).bind(now + 180, now, loaded.id, config.mode, now).first<GiftcardOrder>();
  if (!order) return;

  const api = createProviders(config, fetcher);
  const link = order.link_id ? await api.getLink(order.link_id) : await api.findLink(order.id);
  if (!link) {
    if (order.state === "awaiting_payment" && now >= order.expires_at + 300) {
      await db.prepare(`UPDATE giftcard_orders SET state = 'cancelled', coins_returned = 1
        WHERE id = ? AND state = 'awaiting_payment' AND link_id IS NULL
      `).bind(order.id).run();
    }
    return;
  }
  if (!linkMatches(order, link)) return markPaymentIssue(db, order, "Payment link mismatch");
  if (["expired", "cancelled"].includes(link.status) && link.amount_paid === 0 && order.state === "awaiting_payment") {
    await db.prepare("UPDATE giftcard_orders SET state = 'cancelled', coins_returned = 1 WHERE id = ? AND state = 'awaiting_payment'")
      .bind(order.id).run();
    return;
  }
  if (link.status !== "paid" || link.amount_paid !== order.pay_paise || !/^order_[A-Za-z0-9]+$/.test(link.order_id)) return;
  const paymentId = order.payment_id ?? link.payments?.find(p => p.status === "captured" && p.amount === order.pay_paise)?.payment_id;
  if (!paymentId || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) return;
  const payment = await api.getPayment(paymentId);
  if (payment.id !== paymentId || payment.order_id !== link.order_id || payment.amount !== order.pay_paise || payment.currency !== "INR") {
    return markPaymentIssue(db, order, "Payment details mismatch");
  }
  if (!Number.isSafeInteger(payment.amount_refunded) || payment.amount_refunded < 0) return;
  if (payment.amount_refunded > 0) {
    return markPaymentIssue(db, order, "Payment refunded", payment.amount_refunded === order.pay_paise);
  }
  const hasHold = await db.prepare("SELECT 1 FROM giftcard_payment_holds WHERE mode = ? AND payment_id = ?")
    .bind(config.mode, paymentId).first();
  if (hasHold) return markPaymentIssue(db, order, "Payment refund or dispute requires review");
  if (!payment.captured || payment.status !== "captured" || order.state === "review") return;

  if (order.state === "delivered") {
    await db.prepare(`UPDATE giftcard_orders SET reward_state = 'earned', next_check = ?
      WHERE id = ? AND state = 'delivered' AND reward_state = 'pending' AND release_at <= ?
    `).bind(now + 31536000, order.id, now).run();
    return;
  }

  const claim = await db.prepare(`UPDATE giftcard_orders
    SET state = 'issuing', payment_id = ?, link_id = ?, issuance_started = 1
    WHERE id = ? AND state IN ('awaiting_payment','paid') AND NOT EXISTS (
      SELECT 1 FROM giftcard_payment_holds WHERE mode = ? AND payment_id = ?
    ) RETURNING id
  `).bind(paymentId, link.id, order.id, config.mode, paymentId).first();

  let voucher;
  if (claim) {
    voucher = await api.issue(order.id, order.supplier_id, order.face_paise, order.email);
  } else if (order.state === "issuing") {
    try {
      voucher = await api.lookupIssued(order.id);
    } catch (error) {
      if (!(error instanceof ProviderError) || error.status !== 404 || order.supplier_order_id) throw error;
      voucher = await api.issue(order.id, order.supplier_id, order.face_paise, order.email);
    }
  } else {
    return;
  }
  const matchesVoucher = voucher.items.length === 1 && voucher.items[0].productId === order.supplier_id &&
    voucher.items[0].currency === "INR" && Math.round(voucher.items[0].denomination * 100) === order.face_paise;
  if (voucher.status === "delivered" && matchesVoucher) {
    const release = epoch() + order.hold_days * 86400;
    await db.prepare(`UPDATE giftcard_orders SET state = 'delivered', supplier_order_id = ?,
      reward_state = 'pending',
      release_at = ?, next_check = ? WHERE id = ? AND state = 'issuing'
    `).bind(voucher.id, release, release, order.id).run();
  } else if (voucher.status === "delivered" || ["cancelled", "canceled", "failed"].includes(voucher.status ?? "")) {
    await db.prepare(`UPDATE giftcard_orders SET state = 'review', supplier_order_id = ?,
      review_reason = ?
      WHERE id = ? AND state = 'issuing'
    `).bind(voucher.id, voucher.status === "delivered" ? "Supplier delivery details did not match the order."
      : "Supplier did not deliver. Verify supplier status and handle refund in Razorpay.", order.id).run();
  } else {
    await db.prepare("UPDATE giftcard_orders SET supplier_order_id = ?, next_check = ? WHERE id = ? AND state = 'issuing'")
      .bind(voucher.id, epoch() + 3600, order.id).run();
  }
}
