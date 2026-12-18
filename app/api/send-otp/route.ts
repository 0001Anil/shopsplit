
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

interface OTPEnv {
  DB: D1Database;
  OTP_SECRET: string;
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
}

function generateOTP(): string {
  const values = new Uint32Array(1);
  do {
    crypto.getRandomValues(values);
  } while (values[0] >= 4294000000);

  return String(values[0] % 1000000).padStart(6, "0");
}

async function hashOTP(
  otp: string,
  userId: string,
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
    encoder.encode(`${userId}:${otp}`)
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      email?: unknown;
    };

    const email =
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, message: "Enter a valid email address." },
        { status: 400 }
      );
    }

    const { env } = getCloudflareContext();
    const {
      DB,
      OTP_SECRET,
      RESEND_API_KEY,
      RESEND_FROM_EMAIL
    } = env as unknown as OTPEnv;

    if (!OTP_SECRET || !RESEND_API_KEY || !RESEND_FROM_EMAIL) {
      throw new Error("Missing email configuration");
    }

    const user = await DB.prepare(
      "SELECT id, email_verified FROM users WHERE email = ?"
    )
      .bind(email)
      .first<{ id: string; email_verified: number }>();

    const genericResponse = {
      success: true,
      message: "If eligible, a verification code will be sent."
    };

    if (!user || user.email_verified === 1) {
      return NextResponse.json(genericResponse);
    }

    const now = Date.now();
    const otp = generateOTP();
    const otpHash = await hashOTP(otp, user.id, OTP_SECRET);
    const expiresAt = now + 5 * 60 * 1000;

    const result = await DB.prepare(`
      INSERT INTO email_otps
      (user_id, otp_hash, expires_at, attempts, created_at, used_at)
      VALUES (?, ?, ?, 0, ?, NULL)
      ON CONFLICT(user_id) DO UPDATE SET
        otp_hash = excluded.otp_hash,
        expires_at = excluded.expires_at,
        attempts = 0,
        created_at = excluded.created_at,
        used_at = NULL
      WHERE email_otps.created_at <= ?
    `)
      .bind(user.id, otpHash, expiresAt, now, now - 60000)
      .run();

    if (result.meta.changes === 0) {
      return NextResponse.json(genericResponse);
    }

    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: `ShopSplit <${RESEND_FROM_EMAIL}>`,
          to: [email],
          subject: "Your ShopSplit verification code",
          html: `
            <div style="background:#f8f2fc;padding:30px;font-family:Arial,sans-serif;">
              <div style="max-width:480px;margin:auto;background:white;padding:30px;border-radius:20px;text-align:center;">
                <h1 style="color:#9273c6;">ShopSplit</h1>
                <p>Compare before you buy</p>
                <h2>Verify your email address</h2>
                <p>Your verification code is:</p>
                <div style="font-size:36px;letter-spacing:8px;font-weight:bold;color:#9273c6;background:#f4edfc;padding:20px;border-radius:12px;">
                  ${otp}
                </div>
                <p>This code is valid for 5 minutes.</p>
                <p>Do not share this code with anyone.</p>
                <hr />
                <p style="color:#888;font-size:12px;">
                  If you did not request this code, ignore this email.
                </p>
                <p>Team ShopSplit</p>
              </div>
            </div>
          `
        })
      }
    );

    if (!response.ok) {
      await DB.prepare(
        "UPDATE email_otps SET expires_at = 0 WHERE user_id = ? AND otp_hash = ?"
      ).bind(user.id, otpHash).run();

      console.error("Resend delivery request failed:", response.status);
    }

    return NextResponse.json(genericResponse);

  } catch (error) {
    console.error(
  "OTP request failed:",
  error instanceof Error ? error.message : "Unknown error"
);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process request. Please try again."
      },
      { status: 500 }
    );
  }
}
