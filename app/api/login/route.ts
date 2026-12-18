import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { syncUser } from "../../../lib/supabase/sync-user";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  checkLoginLimit,
  clearLoginAttempts,
} from "../../../lib/supabase/rate-limit";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");

    if (origin !== new URL(request.url).origin) {
      return NextResponse.json(
        { success: false, message: "Invalid origin." },
        { status: 403, headers }
      );
    }

    const rawBody: unknown = await request.json().catch(() => null);

    const body =
      rawBody !== null &&
      typeof rawBody === "object" &&
      !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (
      !email ||
      !password ||
      email.length > 254 ||
      password.length > 128 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email and password.",
        },
        { status: 400, headers }
      );
    }

    const limit = await checkLoginLimit(email, request);

    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many login attempts. Please try again later.",
        },
        {
          status: 429,
          headers: {
            ...headers,
            "Retry-After": String(Math.max(1, limit.retryAfter)),
          },
        }
      );
    }

    const supabase = await createClient();

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error) {
      if (error.status === 429) {
        return NextResponse.json(
          {
            success: false,
            message: "Too many attempts. Please try again later.",
          },
          { status: 429, headers }
        );
      }

      return NextResponse.json(
        {
          success: false,
          message: "Invalid credentials or email not verified.",
        },
        { status: 401, headers }
      );
    }

    if (!data.user?.email_confirmed_at || !data.session) {
      await supabase.auth.signOut({ scope: "local" });

      return NextResponse.json(
        {
          success: false,
          message: "Please verify your email before logging in.",
        },
        { status: 403, headers }
      );
    }

    try {
      await syncUser(data.user);

      const { env } = await getCloudflareContext({
        async: true,
      });

      const user = await env.DB.prepare(`
        SELECT id, name, email
        FROM users
        WHERE id = ?
          AND email_verified = 1
      `)
        .bind(data.user.id)
        .first<{
          id: string;
          name: string;
          email: string;
        }>();

      if (!user) {
        throw new Error("User profile unavailable.");
      }

      try {
        await clearLoginAttempts(limit.attemptKey);
      } catch {
        console.error("Login attempt cleanup failed.");
      }

      return NextResponse.json(
        {
          success: true,
          message: "Login successful!",
          user,
        },
        { headers }
      );

    } catch {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("Account synchronisation failed.");
    }

  } catch {
    console.error("ShopSplit login failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to log in. Please try again.",
      },
      { status: 500, headers }
    );
  }
}

