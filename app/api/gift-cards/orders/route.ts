import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isSameOrigin, requireUser } from "../../../../lib/auth/require-user";
import { readLimitedRequestBody } from "../../../../lib/products/request-body";
import { authHeaders } from "../../../../lib/supabase/security";
import { buyerMode } from "../../../../lib/giftcards/config";
import { getCheckout, getOrder, OrderError, orderIdPattern, placeGiftcardOrder } from "../../../../lib/giftcards/orders";

function json(status: number, data: object) {
  return NextResponse.json(data, { status, headers: authHeaders });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json(403, { message: "Invalid request origin." });
  try {
    const auth = await requireUser();
    if (!auth) return json(401, { message: "Log in to buy a gift card." });
    const { env } = await getCloudflareContext({ async: true });
    const origin = new URL(request.url);
    const config = buyerMode(env, origin.hostname);
    if (!config) return json(503, { message: "Gift card checkout is unavailable." });
    let input;
    try { input = JSON.parse(await readLimitedRequestBody(request, 2048)); }
    catch { return json(400, { message: "Invalid checkout request." }); }

    let order;
    if (typeof input?.orderId === "string" && orderIdPattern.test(input.orderId)) {
      order = await getOrder(auth.db, input.orderId);
      if (!order || order.user_id !== auth.userId) return json(404, { message: "Order unavailable." });
    } else {
      if (typeof input?.requestId !== "string" || !orderIdPattern.test(input.requestId) ||
        typeof input.productId !== "string" || !orderIdPattern.test(input.productId) ||
        typeof input.useCoins !== "boolean" || input.acceptedTerms !== true ||
        typeof input.termsUrl !== "string" || input.termsUrl.length > 800 || !Number.isSafeInteger(input.due) ||
        !Number.isSafeInteger(input.used) || !Number.isSafeInteger(input.earned)) {
        return json(400, { message: "Invalid gift card selection." });
      }
      order = await placeGiftcardOrder(auth.db, auth.userId, config, input);
    }
    const callbackOrigin = config.mode === "live" ? "https://shopsplit.in" : origin.origin;
    const url = await getCheckout(auth.db, order, config, callbackOrigin).catch(() => null);
    return json(200, { orderId: order.id, url });
  } catch (error) {
    if (error instanceof OrderError) return json(error.status, { message: error.message });
    return json(503, { message: "Checkout is temporarily unavailable. Check your gift card orders before retrying." });
  }
}
