import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { syncUser } from "../../../lib/supabase/sync-user";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

export async function GET() {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user?.email_confirmed_at) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { headers }
      );
    }

    await syncUser(data.user);

    const { env } = await getCloudflareContext({
      async: true,
    });

    const user = await env.DB.prepare(`
      SELECT id, name, email, email_verified
      FROM users
      WHERE id = ?
        AND email_verified = 1
    `)
      .bind(data.user.id)
      .first<{
        id: string;
        name: string;
        email: string;
        email_verified: number;
      }>();

    if (!user) {
      throw new Error("User profile unavailable.");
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
      { headers }
    );

  } catch {
    console.error("Session verification failed.");

    return NextResponse.json(
      {
        success: false,
        authenticated: false,
        user: null,
        message: "Unable to verify session.",
      },
      { status: 500, headers }
    );
  }
}
