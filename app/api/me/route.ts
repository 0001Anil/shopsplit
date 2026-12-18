
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

function toHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(value: string) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return toHex(new Uint8Array(result));
}

const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};

function unauthorized() {
  return NextResponse.json(
    {
      success: false,
      authenticated: false,
      user: null,
      message: "Not logged in.",
    },
    {
      status: 401,
      headers,
    }
  );
}

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(
      "shopsplit_session"
    )?.value;

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      return unauthorized();
    }

    const tokenHash = await sha256(token);

    const { env } = getCloudflareContext();
    const db = env.DB;

    const now = Math.floor(Date.now() / 1000);

    const user = await db.prepare(`
      SELECT
        users.id,
        users.name,
        users.email,
        users.email_verified
      FROM sessions
      INNER JOIN users
        ON users.id = sessions.user_id
      WHERE sessions.token_hash = ?
        AND sessions.expires_at > ?
        AND users.email_verified = 1
      LIMIT 1
    `)
      .bind(tokenHash, now)
      .first<{
        id: string;
        name: string;
        email: string;
        email_verified: number;
      }>();

    if (!user) {
      return unauthorized();
    }

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          emailVerified: user.email_verified === 1,
        },
      },
      {
        status: 200,
        headers,
      }
    );

  } catch (error) {
    console.error("Session verification failed:", error);

    return NextResponse.json(
      {
        success: false,
        authenticated: false,
        user: null,
        message: "Unable to verify session.",
      },
      {
        status: 500,
        headers,
      }
    );
  }
}
