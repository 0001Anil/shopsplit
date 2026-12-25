import { validateOrigin } from "../../../lib/supabase/security";

import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { syncUser } from "../../../lib/supabase/sync-user";

export async function POST(request: Request) {
  const originError = validateOrigin(request);

  if (originError) {
    return originError;
  }
  try {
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

    const otp =
      typeof body.otp === "string"
        ? body.otp.trim()
        : "";

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{6}$/.test(otp)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email and six-digit OTP.",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: "email",
    });

    if (
      error ||
      !data.user?.email_confirmed_at ||
      !data.session
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid or expired OTP. Please try again.",
        },
        { status: 400 }
      );
    }

    const account = await syncUser(data.user);
    if (account.suspended) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json({
        success: false,
        message: "This account is suspended. Contact ShopSplit support for help.",
      }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }

    return NextResponse.json({
      success: true,
      message: "Email verified successfully!",
    });

  } catch {
    console.error("Verification or account synchronisation failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete verification. Please try logging in.",
      },
      { status: 500 }
    );
  }
}
