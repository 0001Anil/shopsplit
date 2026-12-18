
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

    const token = request.cookies.get(
      "shopsplit_session"
    )?.value;

    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const tokenHash = await sha256(token);

      const { env } = getCloudflareContext();

      await env.DB.prepare(
        "DELETE FROM sessions WHERE token_hash = ?"
      )
        .bind(tokenHash)
        .run();
    }

    const response = NextResponse.json(
      {
        success: true,
        message: "Logged out successfully.",
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

    response.cookies.set("shopsplit_session", "", {
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return response;

  } catch (error) {
    console.error("Logout failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to log out. Please try again.",
      },
      { status: 500 }
    );
  }
}
