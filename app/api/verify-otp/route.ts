import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

async function hashOtp(
  userId: string,
  otp: string,
  secret: string
) {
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
    encoder.encode(`${userId}:${otp}`)
  );

  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(request: Request) {
  try {
    const { env } = getCloudflareContext();

    const db = env.DB;

    const secret = (
      env as typeof env & { OTP_SECRET?: string }
    ).OTP_SECRET;

    if (!secret) {
      throw new Error("OTP_SECRET is missing");
    }

    const body = await request.json() as {
      email?: unknown;
      otp?: unknown;
    };

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const otp =
      typeof body.otp === "string"
        ? body.otp.trim()
        : "";

    if (!email || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email and six-digit OTP.",
        },
        { status: 400 }
      );
    }

    const record = await db.prepare(`
      SELECT
        users.id,
        email_otps.otp_hash,
        email_otps.expires_at,
        email_otps.attempts,
        email_otps.created_at,
        email_otps.used_at
      FROM users
      JOIN email_otps
        ON users.id = email_otps.user_id
      WHERE users.email = ?
        AND users.email_verified = 0
    `)
      .bind(email)
      .first<{
        id: string;
        otp_hash: string;
        expires_at: number;
        attempts: number;
        created_at: number;
        used_at: number | null;
      }>();

    const now = Date.now();

    if (
      !record ||
      record.used_at !== null ||
      record.expires_at <= now ||
      record.attempts >= 5
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid or expired OTP. Request a new code.",
        },
        { status: 400 }
      );
    }

    const submittedHash = await hashOtp(
      record.id,
      otp,
      secret
    );

    if (submittedHash !== record.otp_hash) {
      await db.prepare(`
        UPDATE email_otps
        SET attempts = attempts + 1
        WHERE user_id = ?
          AND created_at = ?
          AND used_at IS NULL
          AND expires_at > ?
          AND attempts < 5
      `)
        .bind(record.id, record.created_at, Date.now())
        .run();

      return NextResponse.json(
        {
          success: false,
          message: "Incorrect OTP. Please try again.",
        },
        { status: 400 }
      );
    }

    const verifiedAt = Date.now();

    const results = await db.batch([
      db.prepare(`
        UPDATE email_otps
        SET used_at = ?
        WHERE user_id = ?
          AND created_at = ?
          AND otp_hash = ?
          AND used_at IS NULL
          AND expires_at > ?
          AND attempts < 5
      `).bind(
        verifiedAt,
        record.id,
        record.created_at,
        submittedHash,
        verifiedAt
      ),

      db.prepare(`
        UPDATE users
        SET email_verified = 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND email_verified = 0
          AND changes() = 1
      `).bind(record.id),
    ]);

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "OTP is no longer valid.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Email verified successfully!",
    });

  } catch (error) {
    console.error("OTP verification error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Verification failed. Please try again.",
      },
      { status: 500 }
    );
  }
}