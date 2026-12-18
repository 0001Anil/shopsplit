
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const SESSION_DURATION = 7 * 24 * 60 * 60;
const ATTEMPT_WINDOW = 15 * 60;
const MAX_ATTEMPTS = 5;

function toHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(value: string) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return toHex(new Uint8Array(result));
}

async function verifyPassword(
  password: string,
  storedHash: string
) {
  const parts = storedHash.split("$");

  if (parts.length !== 4) return false;

  const [algorithm, iterationText, saltHex, expectedHash] =
    parts;

  const iterations = Number(iterationText);

  if (
    algorithm !== "pbkdf2_sha256" ||
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > 1000000 ||
    !/^(?:[a-f0-9]{2})+$/i.test(saltHex) ||
    !/^[a-f0-9]{64}$/i.test(expectedHash)
  ) {
    return false;
  }

  const salt = new Uint8Array(saltHex.length / 2);

  for (let i = 0; i < salt.length; i++) {
    salt[i] = parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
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

  const actualHash = toHex(new Uint8Array(bits));

  let difference = 0;

  for (let i = 0; i < 64; i++) {
    difference |=
      actualHash.charCodeAt(i) ^
      expectedHash.toLowerCase().charCodeAt(i);
  }

  return difference === 0;
}

export async function POST(request: Request) {
  try {
    const { env } = getCloudflareContext();
    const db = env.DB;

    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
    } | null;

    const email =
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body?.password === "string"
        ? body.password
        : "";

    if (
      !email ||
      !password ||
      email.length > 254 ||
      password.length > 1024
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid email and password.",
        },
        { status: 400 }
      );
    }

    const now = Math.floor(Date.now() / 1000);

    const ip =
      request.headers.get("CF-Connecting-IP") || "local";

    const attemptKey = await sha256(
      email + "|" + ip
    );

    const attempt = await db.prepare(`
      INSERT INTO login_attempts
        (attempt_key, attempts, window_started_at, blocked_until)
      VALUES (?, 1, ?, 0)
      ON CONFLICT(attempt_key) DO UPDATE SET
        attempts = CASE
          WHEN window_started_at <= ? THEN 1
          ELSE attempts + 1
        END,
        window_started_at = CASE
          WHEN window_started_at <= ? THEN excluded.window_started_at
          ELSE window_started_at
        END,
        blocked_until = CASE
          WHEN window_started_at <= ? THEN 0
          WHEN attempts >= ? THEN window_started_at + ?
          ELSE blocked_until
        END
      RETURNING attempts, blocked_until
    `)
      .bind(
        attemptKey,
        now,
        now - ATTEMPT_WINDOW,
        now - ATTEMPT_WINDOW,
        now - ATTEMPT_WINDOW,
        MAX_ATTEMPTS,
        ATTEMPT_WINDOW
      )
      .first<{
        attempts: number;
        blocked_until: number;
      }>();

    if (
      !attempt ||
      attempt.attempts > MAX_ATTEMPTS ||
      attempt.blocked_until > now
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many attempts. Please try again later.",
        },
        { status: 429 }
      );
    }

    const user = await db.prepare(`
      SELECT id, name, email, email_verified, password_hash
      FROM users
      WHERE email = ?
    `)
      .bind(email)
      .first<{
        id: string;
        name: string;
        email: string;
        email_verified: number;
        password_hash: string | null;
      }>();

    const validPassword = await verifyPassword(
      password,
      user?.password_hash ??
        "pbkdf2_sha256$100000$00000000000000000000000000000000$" +
        "0".repeat(64)
    );

    if (!user || !user.password_hash || !validPassword) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    if (user.email_verified !== 1) {
      return NextResponse.json(
        {
          success: false,
          message: "Please verify your email before logging in.",
          requiresVerification: true,
        },
        { status: 403 }
      );
    }

    const token = toHex(
      crypto.getRandomValues(new Uint8Array(32))
    );

    const tokenHash = await sha256(token);

    await db.batch([
      db.prepare(`
        INSERT INTO sessions
          (id, user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        user.id,
        tokenHash,
        now + SESSION_DURATION,
        now
      ),

      db.prepare(`
        DELETE FROM login_attempts WHERE attempt_key = ?
      `).bind(attemptKey),
    ]);

    const response = NextResponse.json({
      success: true,
      message: "Login successful!",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });

    response.cookies.set("shopsplit_session", token, {
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION,
    });

    return response;

  } catch (error) {
    console.error("Login failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to log in. Please try again.",
      },
      { status: 500 }
    );
  }
}
