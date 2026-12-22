import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { syncUser } from "../../../lib/supabase/sync-user";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const SITE_URL = "https://shopsplit.in";

function redirectTo(path: string) {
  const response = NextResponse.redirect(
    new URL(path, SITE_URL),
    303
  );

  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  response.headers.set("Referrer-Policy", "no-referrer");

  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);

  if (url.origin !== SITE_URL) {
    return new NextResponse("Invalid origin.", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const codes = url.searchParams.getAll("code");
  const code = codes[0];

  if (
    url.searchParams.has("error") ||
    codes.length !== 1 ||
    !code ||
    code.length > 2048
  ) {
    return redirectTo("/login?error=google_auth_failed");
  }

  try {
    const supabase = await createClient();

    const { data, error } =
      await supabase.auth.exchangeCodeForSession(code);

    if (error || !data.session) {
      return redirectTo("/login?error=google_auth_failed");
    }

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      const user = userData.user;

      if (
        userError ||
        !user?.id ||
        !user.email ||
        !user.email_confirmed_at
      ) {
        throw new Error("Verified user required.");
      }

      await syncUser(user);

      const { env } = await getCloudflareContext({
        async: true,
      });

      const profile = await env.DB.prepare(`
        SELECT id
        FROM users
        WHERE id = ?
          AND email_verified = 1
      `).bind(user.id).first();

      if (!profile) {
        throw new Error("User profile unavailable.");
      }

      return redirectTo("/");

    } catch {
      await supabase.auth.signOut({ scope: "local" });

      console.error("Google account synchronisation failed.");

      return redirectTo("/login?error=account_sync_failed");
    }

  } catch {
    console.error("Google authentication callback failed.");

    return redirectTo("/login?error=google_auth_failed");
  }
}
