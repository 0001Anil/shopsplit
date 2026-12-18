import { validateOrigin } from "../../../lib/supabase/security";
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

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
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email address.",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });

    if (error) {
      console.warn("OTP resend status:", error.status);
    }

    return NextResponse.json({
      success: true,
      message: "If eligible, a new verification code will be sent.",
    });

  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Unable to process request. Please try again.",
      },
      { status: 500 }
    );
  }
}
