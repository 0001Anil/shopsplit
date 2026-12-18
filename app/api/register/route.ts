
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";

async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const iterations = 600000;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    key,
    256
  );

  const toHex = (bytes: Uint8Array) =>
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  return `pbkdf2_sha256$${iterations}$${toHex(salt)}$${toHex(
    new Uint8Array(bits)
  )}`;
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json().catch(() => null);

if (
  !rawBody ||
  typeof rawBody !== "object" ||
  Array.isArray(rawBody)
) {
  return NextResponse.json(
    {
      success: false,
      message: "Invalid registration data.",
    },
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
          message: "Password must contain 12–128 characters.",
        },
        { status: 400 }
      );
    }

    const { env } = await getCloudflareContext({ async: true });
    const db = (env as CloudflareEnv).DB;

    const existingUser = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(email)
      .first();

    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to register with these details.",
        },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users
          (id, name, email, password_hash, email_verified)
          VALUES (?, ?, ?, ?, 0)`
        )
        .bind(userId, name, email, passwordHash),

      db
        .prepare(
          `INSERT INTO wallets
          (user_id, available_points, pending_points, redeemed_points)
          VALUES (?, 0, 0, 0)`
        )
        .bind(userId),
    ]);

    return NextResponse.json(
      {
        success: true,
        message: "Account created. Email verification is required.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Registration failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
