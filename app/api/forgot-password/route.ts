import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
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

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email address.",
        },
        { status: 400, headers }
      );
    }

    const supabase = await createClient();

    const { error } =
      await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      console.error(
        "Password recovery request failed:",
        error.status
      );
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "If an account exists with this email, you will receive a password recovery code.",
      },
      { headers }
    );

  } catch {
    console.error("Password recovery request failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process your request. Please try again.",
      },
      { status: 500, headers }
    );
  }
}
