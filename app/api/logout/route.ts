import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");

    if (origin !== new URL(request.url).origin) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid origin.",
        },
        { status: 403, headers }
      );
    }

    const supabase = await createClient();

    const { error } = await supabase.auth.signOut({
      scope: "local",
    });

    if (error) {
      throw new Error("Session termination failed.");
    }

    const response = NextResponse.json(
      {
        success: true,
        message: "Logged out successfully!",
      },
      { headers }
    );

    response.cookies.set("shopsplit_session", "", {
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return response;

  } catch {
    console.error("ShopSplit logout failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to log out. Please try again.",
      },
      { status: 500, headers }
    );
  }
}
