import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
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

    const account = await syncUser(data.user);
    if (account.suspended) {
      return NextResponse.json(
        { success: true, authenticated: false, user: null }, { headers }
      );
    }

    if (!account.verified) {
      throw new Error("User profile unavailable.");
    }

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: { ...account.profile, emailVerified: true },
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
