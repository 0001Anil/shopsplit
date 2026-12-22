import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function POST(request: Request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "Vary": "Cookie",
  };

  try {
    const origin = new URL(request.url).origin;

    if (
      origin !== "https://shopsplit.in" ||
      request.headers.get("origin") !== origin
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid origin." },
        { status: 403, headers }
      );
    }

    const supabase = await createClient();

    const { data, error } =
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: "https://shopsplit.in/auth/callback",
          skipBrowserRedirect: true,
        },
      });

    if (error || !data.url) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to start Google login.",
        },
        { status: 400, headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        url: data.url,
      },
      { headers }
    );

  } catch {
    console.error("Google authentication initiation failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Google login is temporarily unavailable.",
      },
      { status: 500, headers }
    );
  }
}
