import { priceTrackingAvailable, priceAlertsAvailable, priceHistoryAvailable } from "../../../lib/price-tracking/server-config";
import { getTargetHits } from "../../../lib/price-tracking/target-hits";
import { NextResponse } from "next/server";
import {
  requireUser,
  isSameOrigin
} from "../../../lib/auth/require-user";
import { checkRateLimit } from "../../../lib/products/search-rate-limit";
import { verifyTrackedProduct } from "../../../lib/price-tracking/verify-product";
import {
  PRICE_TRACKING_LIMITS,
  validWatchId,
  validBoolean,
  validPrice
} from "../../../lib/price-tracking/validation";

export const dynamic = "force-dynamic";

function reply(
  data: object,
  status = 200,
  extraHeaders: Record<string, string> = {}
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Vary": "Cookie",
      ...extraHeaders
    }
  });
}

async function readBody(request: Request) {
  const type = request.headers.get("content-type") || "";

  if (type.split(";")[0].trim().toLowerCase() !== "application/json") {
    return null;
  }

  const reader = request.body?.getReader();

  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > PRICE_TRACKING_LIMITS.maxBodyBytes) {
        await reader.cancel();
        return null;
      }

      chunks.push(value);
    }

    const bytes = new Uint8Array(size);
    let offset = 0;

    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    );

    return data &&
      typeof data === "object" &&
      !Array.isArray(data)
      ? data
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: Request) {
  try {

    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        message: "Please log in."
      }, 401);
    }

    const includeHistory = new URL(request.url).searchParams.get("include") === "targets" && await priceHistoryAvailable();
    const result = await auth.db.prepare(`
      SELECT w.id, w.product_id, w.retailer, w.title,
             image_url, product_url, initial_price,
             target_price, w.currency, active,
             notifications_enabled, w.created_at, w.updated_at,
             ${includeHistory ? "o.price" : "NULL"} AS latest_price,
             ${includeHistory ? "o.observed_at" : "NULL"} AS latest_observed_at
      FROM price_watches w
      ${includeHistory ? `LEFT JOIN price_observations o ON o.id = (
        SELECT latest.id FROM price_observations latest
        WHERE latest.product_id = w.product_id AND latest.retailer = w.retailer
          AND latest.currency = w.currency AND latest.source IN ('serpapi', 'serper')
          AND latest.price > 0 AND latest.observed_at BETWEEN 1 AND unixepoch() * 1000
        ORDER BY latest.observed_at DESC LIMIT 1
      )` : ""}
      WHERE user_id = ?
      ORDER BY w.created_at DESC
      LIMIT 50
    `).bind(auth.userId).all();

    const targetHits = includeHistory
      ? await getTargetHits(auth.db, auth.userId)
      : undefined;

    return reply({
      success: true,
      items: result.results,
      targetHits,
    });
  } catch {
    return reply({
      success: false,
      message: "Unable to load tracked products."
    }, 500);
  }
}

export async function POST(request: Request) {
  try {
    if (!(await priceTrackingAvailable())) {
      return reply({
        success: false,
        code: "PRICE_TRACKING_DISABLED",
        message: "Price tracking is coming soon."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return reply({
        success: false,
        message: "Invalid origin."
      }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        message: "Please log in."
      }, 401);
    }

    const limit = await checkRateLimit(
      auth.db,
      `price-watch:mutation:${auth.userId}`,
      PRICE_TRACKING_LIMITS.mutationsPerMinute,
      PRICE_TRACKING_LIMITS.mutationWindowMs
    );

    if (!limit.allowed) {
      return reply({
        success: false,
        message: "Too many requests.",
        retryAfter: limit.retryAfter
      }, 429, {
        "Retry-After": String(limit.retryAfter)
      });
    }

    const body = await readBody(request);

    if (!body || !validPrice(body.targetPrice)) {
      return reply({
        success: false,
        message: "Invalid tracking request."
      }, 400);
    }

    const product = await verifyTrackedProduct(
      auth.db,
      body.query,
      body.productId,
      body.retailer
    );

    if (!product || !validPrice(product.price)) {
      return reply({
        success: false,
        message: "Product unavailable. Please search again."
      }, 400);
    }

    const now = Date.now();
    const id = crypto.randomUUID();

    const result = await auth.db.prepare(`
      INSERT INTO price_watches (
        id, user_id, product_id, retailer, title,
        image_url, product_url, initial_price,
        target_price, currency, active,
        notifications_enabled, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', 1, 0, ?, ?
      WHERE (
        SELECT COUNT(*)
        FROM price_watches
        WHERE user_id = ?
      ) < ?
      ON CONFLICT(user_id, retailer, product_id)
      DO NOTHING
    `).bind(
      id,
      auth.userId,
      product.id,
      product.store,
      product.title,
      product.image || null,
      product.url,
      product.price,
      body.targetPrice,
      now,
      now,
      auth.userId,
      PRICE_TRACKING_LIMITS.maxWatchesPerUser
    ).run();

    if (!result.meta.changes) {
      return reply({
        success: false,
        message: "Product already tracked or tracking limit reached."
      }, 409);
    }

    return reply({
      success: true,
      id,
      message: "Price tracking added."
    }, 201);

  } catch {
    return reply({
      success: false,
      message: "Unable to track this product."
    }, 500);
  }
}

export async function PATCH(request: Request) {
  try {

    if (!isSameOrigin(request)) {
      return reply({ success: false, message: "Invalid origin." }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({ success: false, message: "Please log in." }, 401);
    }

    const limit = await checkRateLimit(
      auth.db,
      `price-watch:mutation:${auth.userId}`,
      PRICE_TRACKING_LIMITS.mutationsPerMinute,
      PRICE_TRACKING_LIMITS.mutationWindowMs
    );

    if (!limit.allowed) {
      return reply({
        success: false,
        message: "Too many requests.",
        retryAfter: limit.retryAfter
      }, 429, {
        "Retry-After": String(limit.retryAfter)
      });
    }

    const body = await readBody(request);

    if (!body || !validWatchId(body.id)) {
      return reply({
        success: false,
        message: "Invalid tracking ID."
      }, 400);
    }

    const allowed = ["id", "targetPrice", "active", "notificationsEnabled"];

    if (Object.keys(body).some(key => !allowed.includes(key))) {
      return reply({
        success: false,
        message: "Unsupported update field."
      }, 400);
    }

    if (!(await priceTrackingAvailable())) {
      const shutdownSafe = Object.keys(body).every(key =>
        key === "id" ||
        (key === "active" && body.active === false) ||
        (key === "notificationsEnabled" &&
          body.notificationsEnabled === false)
      );

      if (!shutdownSafe) {
        return reply({
          success: false,
          code: "PRICE_TRACKING_DISABLED",
          message: "Price tracking is currently unavailable."
        }, 503);
      }
    }

    const fields: string[] = [];
    const values: (string | number)[] = [];

    if ("targetPrice" in body) {
      if (!validPrice(body.targetPrice)) {
        return reply({
          success: false,
          message: "Invalid target price."
        }, 400);
      }

      fields.push("target_price = ?");
      values.push(body.targetPrice);
    }

    if ("active" in body) {
      if (!validBoolean(body.active)) {
        return reply({
          success: false,
          message: "Invalid tracking status."
        }, 400);
      }

      fields.push("active = ?");
      values.push(body.active ? 1 : 0);
    }

    if ("notificationsEnabled" in body) {
      if (!validBoolean(body.notificationsEnabled)) {
        return reply({
          success: false,
          message: "Invalid notification preference."
        }, 400);
      }

      if (
        body.notificationsEnabled === true &&
        !(await priceAlertsAvailable())
      ) {
        return reply({
          success: false,
          code: "PRICE_ALERTS_DISABLED",
          message: "Email price alerts are coming soon."
        }, 503);
      }

      fields.push("notifications_enabled = ?");
      values.push(body.notificationsEnabled ? 1 : 0);
    }

    if (!fields.length) {
      return reply({
        success: false,
        message: "No changes supplied."
      }, 400);
    }

    fields.push("updated_at = ?");
    values.push(Date.now(), body.id, auth.userId);

    const results = await auth.db.batch([
      auth.db.prepare(`
        UPDATE price_watches
        SET ${fields.join(", ")}
        WHERE id = ? AND user_id = ?
      `).bind(...values),

      auth.db.prepare(`
        UPDATE price_alerts
        SET status = 'cancelled', delivery_payload = NULL
        WHERE watch_id = ?
          AND status = 'pending'
          AND EXISTS (
            SELECT 1
            FROM price_watches w
            WHERE w.id = price_alerts.watch_id
              AND w.user_id = ?
              AND (
                w.active = 0
                OR w.notifications_enabled = 0
                OR w.target_price != price_alerts.target_price
                OR EXISTS (
                  SELECT 1
                  FROM price_observations o
                  WHERE o.id = price_alerts.observation_id
                    AND o.observed_at < w.updated_at
                )
              )
          )
      `).bind(body.id, auth.userId)
    ]);

    const result = results[0];

    if (!result.meta.changes) {
      return reply({
        success: false,
        message: "Tracked product not found."
      }, 404);
    }

    return reply({
      success: true,
      message: "Tracking settings updated."
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to update tracking settings."
    }, 500);
  }
}

export async function DELETE(request: Request) {
  try {

    if (!isSameOrigin(request)) {
      return reply({ success: false, message: "Invalid origin." }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({ success: false, message: "Please log in." }, 401);
    }

    const limit = await checkRateLimit(
      auth.db,
      `price-watch:mutation:${auth.userId}`,
      PRICE_TRACKING_LIMITS.mutationsPerMinute,
      PRICE_TRACKING_LIMITS.mutationWindowMs
    );

    if (!limit.allowed) {
      return reply({
        success: false,
        message: "Too many requests.",
        retryAfter: limit.retryAfter
      }, 429, {
        "Retry-After": String(limit.retryAfter)
      });
    }

    const body = await readBody(request);

    if (!body || !validWatchId(body.id)) {
      return reply({
        success: false,
        message: "Invalid tracking ID."
      }, 400);
    }

    await auth.db.prepare(`
      DELETE FROM price_watches
      WHERE id = ? AND user_id = ?
    `).bind(body.id, auth.userId).run();

    return reply({
      success: true,
      message: "Tracking removed."
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to remove tracked product."
    }, 500);
  }
}
