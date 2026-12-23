import { priceTrackingAvailable } from "../../../../lib/price-tracking/server-config";
import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth/require-user";
import { validWatchId } from "../../../../lib/price-tracking/validation";

export const dynamic = "force-dynamic";

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Vary": "Cookie"
    }
  });
}

export async function GET(request: Request) {
  try {
    if (!(await priceTrackingAvailable())) {
      return reply({
        success: false,
        code: "PRICE_TRACKING_DISABLED",
        message: "Price tracking is coming soon."
      }, 503);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        error: "Please log in."
      }, 401);
    }

    const params = new URL(request.url).searchParams;
    const watchId = params.get("watchId");
    const days = params.get("days") ?? "30";

    if (
      params.getAll("watchId").length !== 1 ||
      params.getAll("days").length > 1 ||
      !validWatchId(watchId) ||
      !["7", "30", "90"].includes(days)
    ) {
      return reply({
        success: false,
        error: "Invalid history request."
      }, 400);
    }

    const watch = await auth.db.prepare(`
      SELECT id, title, product_id, retailer,
             initial_price, target_price, currency,
             active, created_at
      FROM price_watches
      WHERE id = ? AND user_id = ?
    `).bind(watchId, auth.userId).first();

    if (!watch) {
      return reply({
        success: false,
        error: "Watch not found."
      }, 404);
    }

    const now = Date.now();
    const since = now - Number(days) * 86400000;

    const history = await auth.db.prepare(`
      SELECT price, currency, observed_at, source
      FROM (
        SELECT price, currency, observed_at, source
        FROM price_observations
        WHERE product_id = ?
          AND retailer = ?
          AND currency = ?
          AND observed_at >= ?
          AND observed_at <= ?
        ORDER BY observed_at DESC
        LIMIT 500
      )
      ORDER BY observed_at ASC
    `).bind(
      watch.product_id,
      watch.retailer,
      watch.currency,
      since,
      now
    ).all();

    const observations = history.results ?? [];

    return reply({
      success: true,
      watch,
      periodDays: Number(days),
      observations,
      observationCount: observations.length,
      limit: 500
    });

  } catch {
    return reply({
      success: false,
      error: "Unable to load price history."
    }, 500);
  }
}