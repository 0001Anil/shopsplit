import { getCloudflareContext } from "@opennextjs/cloudflare";
import { readLimitedRequestBody } from "../../../../lib/products/request-body";
import { giftcardConfig } from "../../../../lib/giftcards/config";
import { epoch, markPaymentIssue, orderIdPattern, type GiftcardOrder } from "../../../../lib/giftcards/orders";

export async function POST(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  const config = giftcardConfig(env);
  if (!config) return new Response(null, { status: 503 });
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(signature)) return new Response(null, { status: 403 });
  let raw: string;
  try { raw = await readLimitedRequestBody(request, 64000); }
  catch { return new Response(null, { status: 400 }); }
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encode.encode(config.webhookSecret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/.{2}/g), byte => Number.parseInt(byte, 16));
  if (!await crypto.subtle.verify("HMAC", key, bytes, encode.encode(raw))) return new Response(null, { status: 403 });

  let event;
  try { event = JSON.parse(raw); }
  catch { return new Response(null, { status: 400 }); }

  if (["payment_link.paid", "payment_link.expired", "payment_link.cancelled"].includes(event?.event)) {
    const reference = event.payload?.payment_link?.entity?.reference_id;
    if (typeof reference === "string" && orderIdPattern.test(reference)) {
      await env.DB.prepare(`UPDATE giftcard_orders SET next_check = ?
        WHERE id = ? AND mode = ? AND state = 'awaiting_payment' AND (checked_at IS NULL OR checked_at <= ?)
      `).bind(epoch(), reference, config.mode, epoch() - 180).run();
    }
  } else if (["refund.processed", "payment.dispute.created", "payment.dispute.lost"].includes(event?.event)) {
    const payment = event.payload?.payment?.entity;
    const paymentId = payment?.id ?? event.payload?.refund?.entity?.payment_id ?? event.payload?.dispute?.entity?.payment_id;
    if (typeof paymentId === "string" && /^pay_[a-zA-Z0-9]+$/.test(paymentId)) {
      await env.DB.prepare("INSERT INTO giftcard_payment_holds (mode, payment_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
        .bind(config.mode, paymentId).run();
      const order = await env.DB.prepare("SELECT * FROM giftcard_orders WHERE payment_id = ? AND mode = ?")
        .bind(paymentId, config.mode).first<GiftcardOrder>();
      if (order) {
        const isRefund = event.event === "refund.processed";
        const full = isRefund && payment?.currency === "INR" && payment?.amount === order.pay_paise &&
          payment?.amount_refunded === order.pay_paise;
        await markPaymentIssue(env.DB, order, isRefund ? "Payment refunded" : "Payment disputed", full);
      }
    }
  }
  return new Response(null, { status: 204 });
}
