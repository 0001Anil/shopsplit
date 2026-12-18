
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type ResetEnv = {
  DB: D1Database;
  OTP_SECRET: string;
};

const MAX_ATTEMPTS = 5;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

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

  return `pbkdf2_sha256$${iterations}$${toHex(salt)}$${toHex(
    new Uint8Array(bits)
  )}`;
}

async function hashOTP(
  userId: string,
  otp: string,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`password-reset:${userId}:${otp}`)
  );

  return toHex(new Uint8Array(signature));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;

  for (let i = 0; i < a.length; i++) {
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return difference === 0;
}

function invalidOTP() {
  return NextResponse.json(
    {
      success: false,
      message:
        "Invalid or expired verification code. Please request a new code if necessary.",
    },
    { status: 400 }
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      otp?: unknown;
      password?: unknown;
    } | null;

    const email =
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const otp =
      typeof body?.otp === "string"
        ? body.otp.trim()
        : "";

    const password =
      typeof body?.password === "string"
        ? body.password
        : "";

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{6}$/.test(otp)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email and six-digit code.",
        },
        { status: 400 }
      );
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Password must contain between 8 and 128 characters.",
        },
        { status: 400 }
      );
    }

    const { env } = getCloudflareContext();
    const { DB, OTP_SECRET } = env as unknown as ResetEnv;

    if (!OTP_SECRET) {
      throw new Error("Missing OTP configuration");
    }

    const user = await DB.prepare(`
      SELECT id FROM users
      WHERE email = ?
      AND email_verified = 1
      AND password_hash IS NOT NULL
      AND password_hash != ''
    `)
      .bind(email)
      .first<{ id: string }>();

    if (!user) return invalidOTP();

    const record = await DB.prepare(`
      SELECT otp_hash, expires_at, attempts,
             created_at, used_at
      FROM password_reset_otps
      WHERE user_id = ?
    `)
      .bind(user.id)
      .first<{
        otp_hash: string;
        expires_at: number;
        attempts: number;
        created_at: number;
        used_at: number | null;
      }>();

    const now = Math.floor(Date.now() / 1000);

    if (
      !record ||
      record.used_at !== null ||
      record.expires_at <= now ||
      record.attempts >= MAX_ATTEMPTS
    ) {
      return invalidOTP();
    }

    const submittedHash = await hashOTP(
      user.id,
      otp,
      OTP_SECRET
    );

    // Atomically reserve one verification attempt.
    const attempt = await DB.prepare(`
      UPDATE password_reset_otps
      SET attempts = attempts + 1
      WHERE user_id = ?
        AND otp_hash = ?
        AND created_at = ?
        AND used_at IS NULL
        AND expires_at > ?
        AND attempts < ?
    `)
      .bind(
        user.id,
        record.otp_hash,
        record.created_at,
        now,
        MAX_ATTEMPTS
      )
      .run();

    if (!attempt.meta.changes) {
      return invalidOTP();
    }

    if (!safeEqual(submittedHash, record.otp_hash)) {
      return invalidOTP();
    }

    const passwordHash = await hashPassword(password);
    const resetTime = Math.floor(Date.now() / 1000);

    // All three changes execute in one D1 transaction.
    const results = await DB.batch([
      DB.prepare(`
        UPDATE users
        SET password_hash = ?
        WHERE id = ?
          AND email_verified = 1
          AND EXISTS (
            SELECT 1 FROM password_reset_otps
            WHERE user_id = ?
              AND otp_hash = ?
              AND created_at = ?
              AND used_at IS NULL
              AND expires_at > ?
          )
      `).bind(
        passwordHash,
        user.id,
        user.id,
        record.otp_hash,
        record.created_at,
        resetTime
      ),

      DB.prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
          AND changes() = 1
      `).bind(user.id),

      DB.prepare(`
        UPDATE password_reset_otps
        SET used_at = ?
        WHERE user_id = ?
          AND otp_hash = ?
          AND created_at = ?
          AND used_at IS NULL
          AND EXISTS (
            SELECT 1 FROM users
            WHERE id = ?
              AND password_hash = ?
          )
      `).bind(
        resetTime,
        user.id,
        record.otp_hash,
        record.created_at,
        user.id,
        passwordHash
      ),
    ]);

    if (!results[0].meta.changes) {
      return invalidOTP();
    }

    return NextResponse.json({
      success: true,
      message:
        "Password reset successfully. Please log in with your new password.",
    });

  } catch {
    console.error("Password reset failed");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to reset password. Please try again.",
      },
      { status: 500 }
    );
  }
}
