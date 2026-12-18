
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type ResetEnv = {
  DB: D1Database;
  OTP_SECRET: string;
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
};

const OTP_EXPIRY = 600;
const RESEND_COOLDOWN = 60;

function generateOTP(): string {
  const values = new Uint32Array(1);
  do {
    crypto.getRandomValues(values);
  } while (values[0] >= 4294000000);

  return String(values[0] % 1000000).padStart(6, "0");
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

  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(request: Request) {
  const genericResponse = {
    success: true,
    message:
      "If eligible, a password reset code will be sent to your email.",
  };

  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
    } | null;

    const email =
      typeof body?.email === "string"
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
        { status: 400 }
      );
    }

    const { env } = getCloudflareContext();

    const {
      DB,
      OTP_SECRET,
      RESEND_API_KEY,
      RESEND_FROM_EMAIL,
    } = env as unknown as ResetEnv;

    if (
      !OTP_SECRET ||
      !RESEND_API_KEY ||
      !RESEND_FROM_EMAIL
    ) {
      throw new Error("Missing email configuration");
    }

    const user = await DB.prepare(
      `SELECT id, email_verified
       FROM users
       WHERE email = ?
       AND password_hash IS NOT NULL
       AND password_hash != ''`
    )
      .bind(email)
      .first<{
        id: string;
        email_verified: number;
      }>();

    if (!user || user.email_verified !== 1) {
      return NextResponse.json(genericResponse);
    }

    const now = Math.floor(Date.now() / 1000);
    const otp = generateOTP();

    const otpHash = await hashOTP(
      user.id,
      otp,
      OTP_SECRET
    );

    const result = await DB.prepare(`
      INSERT INTO password_reset_otps
        (user_id, otp_hash, expires_at,
         attempts, created_at, used_at)
      VALUES (?, ?, ?, 0, ?, NULL)

      ON CONFLICT(user_id) DO UPDATE SET
        otp_hash = excluded.otp_hash,
        expires_at = excluded.expires_at,
        attempts = 0,
        created_at = excluded.created_at,
        used_at = NULL

      WHERE password_reset_otps.created_at <= ?
        AND (
          password_reset_otps.attempts < 5
          OR password_reset_otps.expires_at <= ?
        )
    `)
      .bind(
        user.id,
        otpHash,
        now + OTP_EXPIRY,
        now,
        now - RESEND_COOLDOWN,
        now
      )
      .run();

    if (!result.meta.changes) {
      return NextResponse.json(genericResponse);
    }

    try {
      const response = await fetch(
        "https://api.resend.com/emails",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `ShopSplit <${RESEND_FROM_EMAIL}>`,
            to: [email],
            subject: "Reset your ShopSplit password",
            html: `
              <div style="font-family:Arial;
                max-width:480px;margin:auto;
                padding:30px;background:#faf7ff;
                border-radius:16px;">

                <h1 style="color:#9572ca;">
                  ShopSplit
                </h1>

                <h2>Reset your password</h2>

                <p>Use the verification code below
                to reset your ShopSplit password.</p>

                <div style="font-size:36px;
                  font-weight:bold;
                  letter-spacing:8px;
                  text-align:center;
                  background:#eee5fa;
                  padding:20px;
                  border-radius:12px;
                  color:#7955b5;">
                  ${otp}
                </div>

                <p>This code expires in 10 minutes.</p>

                <p>If you did not request a password
                reset, ignore this email.</p>

                <hr />

                <p style="color:#777;font-size:12px;">
                  ShopSplit - Compare before you buy
                </p>
              </div>
            `,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          `Email delivery failed: ${response.status}`
        );
      }
    } catch {
      await DB.prepare(`
        UPDATE password_reset_otps
        SET expires_at = 0
        WHERE user_id = ? AND otp_hash = ?
      `)
        .bind(user.id, otpHash)
        .run();

      console.error("Password reset email delivery failed");
    }

    return NextResponse.json(genericResponse);

  } catch {
    console.error("Password reset request failed");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process request. Please try again.",
      },
      { status: 500 }
    );
  }
}
