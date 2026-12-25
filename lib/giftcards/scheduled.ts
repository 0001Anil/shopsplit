import { giftcardConfig, type GiftcardEnv } from "./config";
import { epoch, reconcileOrder, type GiftcardOrder } from "./orders";

export async function runGiftcardOrders(env: GiftcardEnv) {
  const config = giftcardConfig(env);
  if (!config) return;
  const orders = await env.DB.prepare(`SELECT * FROM giftcard_orders
    WHERE mode = ? AND next_check <= ? AND state IN ('awaiting_payment','paid','issuing','delivered')
    ORDER BY next_check LIMIT 10
  `).bind(config.mode, epoch()).all<GiftcardOrder>();
  const results = await Promise.allSettled(orders.results.map(order => reconcileOrder(env.DB, order, config)));
  if (results.some(result => result.status === "rejected")) {
    console.warn("Some ShopSplit gift card orders could not be reconciled; they remain queued.");
  }
}
