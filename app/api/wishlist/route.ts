import { checkRateLimit } from "../../../lib/products/search-rate-limit";
import { NextResponse } from "next/server";
import { requireUser, isSameOrigin } from "../../../lib/auth/require-user";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers });
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (text.length > max || /[\x00-\x1F\x7F]/.test(text)) return "";
  return text;
}

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 16000) {
    return null;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

async function readBody(request: Request) {
  const type = request.headers.get("content-type") || "";

  if (type.split(";")[0].trim().toLowerCase() !== "application/json") {
    return null;
  }

  const reader = request.body?.getReader();

  if (!reader) return null;

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > 50000) {
        await reader.cancel();
        return null;
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();

    const data = JSON.parse(text);

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }

    return data as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function GET() {
  try {
    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        message: "Please log in."
      }, 401);
    }

    const result = await auth.db.prepare(`
      SELECT id, product_id, retailer, title, price,
             currency, image_url, product_url,
             created_at, updated_at
      FROM wishlists
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 200
    `).bind(auth.userId).all();

    return reply({
      success: true,
      items: result.results
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to load wishlist."
    }, 500);
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) {
      return reply({ success: false, message: "Forbidden." }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({ success: false, message: "Please log in." }, 401);
    }

    const mutationLimit = await checkRateLimit(
      auth.db,
      `wishlist:mutation:${auth.userId}`,
      30,
      60000
    );

    if (!mutationLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many wishlist requests. Please try again shortly.",
          retryAfter: mutationLimit.retryAfter
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "private, no-store",
            "Vary": "Cookie",
            "Retry-After": String(mutationLimit.retryAfter)
          }
        }
      );
    }

    const body = await readBody(request);

    if (!body) {
      return reply({ success: false, message: "Invalid request." }, 400);
    }

    const productId = cleanText(body.productId, 500);
    const retailer = cleanText(body.retailer, 200);
    const title = cleanText(body.title, 1000);
    const imageUrl = safeUrl(body.imageUrl);
    const productUrl = safeUrl(body.productUrl);

    const price = body.price === null ? null : body.price;

    if (
      !productId ||
      !retailer ||
      !title ||
      !productUrl ||
      (
        price !== null &&
        (
          typeof price !== "number" ||
          !Number.isFinite(price) ||
          price < 0 ||
          price > 100000000
        )
      )
    ) {
      return reply({
        success: false,
        message: "Invalid product details."
      }, 400);
    }

    const now = Date.now();

    const result = await auth.db.prepare(`
      INSERT INTO wishlists (
        id, user_id, product_id, retailer, title,
        price, currency, image_url, product_url,
        created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?
      WHERE (
        SELECT COUNT(*) FROM wishlists WHERE user_id = ?
      ) < 200
      OR EXISTS (
        SELECT 1 FROM wishlists
        WHERE user_id = ? AND retailer = ? AND product_id = ?
      )
      ON CONFLICT(user_id, retailer, product_id)
      DO UPDATE SET
        title = excluded.title,
        price = excluded.price,
        image_url = excluded.image_url,
        product_url = excluded.product_url,
        updated_at = excluded.updated_at
    `).bind(
      crypto.randomUUID(),
      auth.userId,
      productId,
      retailer,
      title,
      price,
      imageUrl,
      productUrl,
      now,
      now,
      auth.userId,
      auth.userId,
      retailer,
      productId
    ).run();

    if (!result.meta.changes) {
      return reply({
        success: false,
        message: "Wishlist limit reached."
      }, 409);
    }

    return reply({
      success: true,
      message: "Product saved to wishlist."
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to save product."
    }, 500);
  }
}

export async function DELETE(request: Request) {
  try {
    if (!isSameOrigin(request)) {
      return reply({ success: false, message: "Forbidden." }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({ success: false, message: "Please log in." }, 401);
    }

    const mutationLimit = await checkRateLimit(
      auth.db,
      `wishlist:mutation:${auth.userId}`,
      30,
      60000
    );

    if (!mutationLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many wishlist requests. Please try again shortly.",
          retryAfter: mutationLimit.retryAfter
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "private, no-store",
            "Vary": "Cookie",
            "Retry-After": String(mutationLimit.retryAfter)
          }
        }
      );
    }

    const body = await readBody(request);

    if (!body) {
      return reply({ success: false, message: "Invalid request." }, 400);
    }

    const id = cleanText(body.id, 100);

    if (!id) {
      return reply({ success: false, message: "Invalid item ID." }, 400);
    }

    await auth.db.prepare(`
      DELETE FROM wishlists
      WHERE id = ? AND user_id = ?
    `).bind(id, auth.userId).run();

    return reply({
      success: true,
      message: "Wishlist updated."
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to remove product."
    }, 500);
  }
}