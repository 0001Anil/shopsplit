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

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json(
        { success: false, message: "Invalid registration data." },
        { status: 400 }
      );
    }

    const body = rawBody as Record<string, unknown>;

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string" ? body.password : "";

    if (!name || !email || !password) {
      return NextResponse.json(
        { success: false, message: "All fields are required." },
        { status: 400 }
      );
    }

    if (
      name.length > 100 ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid name or email." },
        { status: 400 }
      );
    }

    if (password.length < 12 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must contain 12-128 characters.",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
        },
      },
    });

    if (error) {
      console.error("Supabase signup error:", error.code);

      return NextResponse.json(
        {
          success: false,
          message:
            "Unable to register. Check your details or try again later.",
        },
        { status: error.status === 429 ? 429 : 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Check your email for a verification code.",
      },
      { status: 201 }
    );
  } catch {
    console.error("Registration request failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Registration failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
