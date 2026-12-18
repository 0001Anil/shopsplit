
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

async function sha256(value: string) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(result))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    const localOrigins = [
      "http://localhost:8787",
      "http://127.0.0.1:8787",
    ];

    const isLocalMatch =
      origin !== null &&
      localOrigins.includes(origin) &&
      localOrigins.includes(requestOrigin);

    if (!origin || (origin !== requestOrigin && !isLocalMatch)) {
      return NextResponse.json(
        { success: false, message: "Invalid origin." },
        { status: 403 }
      );
    }

    const token = request.cookies.get("shopsplit_session")?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: "Please log in first." },
        { status: 401 }
      );
    }

    const { env } = getCloudflareContext();
    const db = env.DB;

    const tokenHash = await sha256(token);
    const now = Math.floor(Date.now() / 1000);

    const session = await db.prepare(`
      SELECT user_id
      FROM sessions
      WHERE token_hash = ?
      AND expires_at > ?
    `)
      .bind(tokenHash, now)
      .first<{ user_id: string }>();

    if (!session) {
      return NextResponse.json(
        { success: false, message: "Session expired. Please log in again." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
    } | null;

    const name =
      typeof body?.name === "string"
        ? body.name.trim()
        : "";

    if (
      name.length < 2 ||
      name.length > 80 ||
      /[\u0000-\u001F\u007F]/.test(name)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid name between 2 and 80 characters.",
        },
        { status: 400 }
      );
    }

    const user = await db.prepare(`
      UPDATE users
      SET name = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND EXISTS (
          SELECT 1 FROM sessions
          WHERE user_id = users.id
          AND token_hash = ?
          AND expires_at > ?
        )
      RETURNING id, name, email
    `)
      .bind(name, session.user_id, tokenHash, now)
      .first<{
        id: string;
        name: string;
        email: string;
      }>();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Account or session unavailable." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully!",
      user,
    });

  } catch (error) {
    console.error("Profile update failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update profile. Please try again.",
      },
      { status: 500 }
    );
  }
}
