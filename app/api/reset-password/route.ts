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

    const password =
      typeof body.newPassword === "string"
        ? body.newPassword
        : typeof body.password === "string"
          ? body.password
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
        { status: 400, headers }
      );
    }

    if (password.length < 12 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must contain 12 to 128 characters.",
        },
        { status: 400, headers }
      );
    }

    const supabase = await createClient();

    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: "recovery",
    });

    if (
      error ||
      !data.session ||
      !data.user?.email_confirmed_at
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid or expired recovery code.",
        },
        { status: 400, headers }
      );
    }

    const { error: updateError } =
      await supabase.auth.updateUser({
        password,
      });

    if (updateError) {
      await supabase.auth.signOut({ scope: "local" });

      return NextResponse.json(
        {
          success: false,
          message: "Unable to update password. Request a new recovery code.",
        },
        { status: 400, headers }
      );
    }

    const { error: signOutError } =
      await supabase.auth.signOut({
        scope: "global",
      });

    if (signOutError) {
      console.error("Post-recovery session revocation failed.");

      return NextResponse.json(
        {
          success: false,
          message: "Password updated, but session termination could not be confirmed.",
        },
        { status: 500, headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successfully! Please log in again.",
      },
      { headers }
    );

  } catch {
    console.error("ShopSplit password reset failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to reset password. Please try again.",
      },
      { status: 500, headers }
    );
  }
}
