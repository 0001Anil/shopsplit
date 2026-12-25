import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isSameOrigin, requireUser } from "../../../../lib/auth/require-user";
import { readLimitedRequestBody } from "../../../../lib/products/request-body";
import { authHeaders } from "../../../../lib/supabase/security";
import { giftcardConfig } from "../../../../lib/giftcards/config";
import { epoch, getOrder, orderIdPattern } from "../../../../lib/giftcards/orders";
import { createProviders } from "../../../../lib/giftcards/providers";

function finish(request: Request, result: string) {
  const response = NextResponse.redirect(new URL(`/admin/gift-cards?result=${result}`, request.url), 303);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function integer(form: URLSearchParams, key: string, min: number, max: number) {
  const raw = form.get(key) ?? "";
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) throw new Error("invalid");
  return value;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403, headers: authHeaders });
  try {
    const auth = await requireUser();
    if (!auth?.isAdmin) return NextResponse.json({ message: "Admin access required." }, { status: auth ? 403 : 401, headers: authHeaders });
    const form = new URLSearchParams(await readLimitedRequestBody(request, 4096));
    const action = form.get("action");
    if (action === "policy") {
      const enabled = form.get("enabled") === "1";
      const earn = integer(form, "earn", 0, 10000);
      const value = integer(form, "redeem", 0, 10000);
      const percent = integer(form, "percent", 0, 90);
      const hold = integer(form, "hold", 1, 90);
      const welcome = integer(form, "welcome", 0, 10000);
      const referral = integer(form, "referral", 0, 10000);
      if (referral % 2 || Boolean(value) !== Boolean(percent)) return finish(request, "invalid");
      if (enabled) {
        const { env } = await getCloudflareContext({ async: true });
        if (!giftcardConfig(env)) return finish(request, "credentials");
        if (form.get("approved") !== "1") return finish(request, "approval");
      }
      await auth.db.prepare(`INSERT INTO giftcard_policy (changed_by, sales_enabled, earn_per_100,
        redeem_paise, redeem_percent, hold_days, welcome_coins, referral_coins) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(auth.userId, Number(enabled), earn, value, percent, hold, welcome, referral).run();
    } else if (action === "product") {
      const brand = form.get("brand")?.trim() ?? "";
      const url = new URL(form.get("terms") ?? "");
      const supplierId = integer(form, "supplier", 1, 2147483647);
      const rupees = integer(form, "rupees", 1, 10000);
      if (!brand || brand.length > 80 || /[\u0000-\u001f\u007f]/.test(brand) ||
        url.protocol !== "https:" || url.username || url.password || url.href.length > 800) return finish(request, "invalid");
      await auth.db.prepare(`INSERT INTO giftcard_products (id, supplier_id, brand, face_paise, terms_url, enabled, changed_by)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(supplier_id, face_paise)
        DO UPDATE SET brand = excluded.brand, terms_url = excluded.terms_url, enabled = excluded.enabled, changed_by = excluded.changed_by
      `).bind(crypto.randomUUID(), supplierId, brand, rupees * 100, url.href,
        Number(form.get("enabled") === "1"), auth.userId).run();
    } else if (action === "product-state") {
      const id = form.get("id") ?? "";
      if (!orderIdPattern.test(id)) return finish(request, "invalid");
      await auth.db.prepare("UPDATE giftcard_products SET enabled = ?, changed_by = ? WHERE id = ?")
        .bind(Number(form.get("enabled") === "1"), auth.userId, id).run();
    } else if (action === "recheck" || action === "refund") {
      const id = form.get("id") ?? "";
      if (!orderIdPattern.test(id)) return finish(request, "invalid");
      const order = await getOrder(auth.db, id);
      const { env } = await getCloudflareContext({ async: true });
      const config = giftcardConfig(env);
      if (!order || !config || order.mode !== config.mode) return finish(request, "invalid");
      if (action === "recheck") {
        await auth.db.prepare(`UPDATE giftcard_orders SET next_check = ? WHERE id = ?
          AND state IN ('awaiting_payment','paid','issuing','delivered')
          AND (checked_at IS NULL OR checked_at <= ?)
        `).bind(epoch(), id, epoch() - 180).run();
      } else {
        if (!order.payment_id) return finish(request, "refund-unverified");
        const api = createProviders(config);
        const payment = await api.getPayment(order.payment_id);
        if (payment.id !== order.payment_id || payment.currency !== "INR" || payment.amount !== order.pay_paise ||
          payment.amount_refunded !== order.pay_paise) return finish(request, "refund-unverified");
        if (order.issuance_started) {
          const supplier = await api.lookupIssued(order.id).catch(() => null);
          if (!supplier || !["cancelled", "canceled", "failed"].includes(supplier.status ?? "")) {
            return finish(request, "refund-unverified");
          }
        }
        await auth.db.prepare(`UPDATE giftcard_orders SET state = 'refunded', coins_returned = 1,
          review_reason = 'Refund verified by administrator', reviewed_by = ?, reviewed_at = ?,
          reward_state = CASE WHEN reward_state IN ('pending','earned') THEN 'reversed' ELSE reward_state END
          WHERE id = ? AND state IN ('review','refunded','issuing','delivered')
        `).bind(auth.userId, epoch(), id).run();
      }
    } else return finish(request, "invalid");
    return finish(request, "saved");
  } catch {
    return finish(request, "invalid");
  }
}
