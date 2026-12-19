import type { NextRequest } from "next/server";
import { isIP } from "node:net";

export function normalizeClientIp(
  value: string | null
): string {

  if (!value) {
    return "unknown";
  }

  const ip = value.trim().toLowerCase();

  if (
    !ip ||
    ip.length > 45 ||
    ip.includes(",") ||
    ip.includes("%")
  ) {
    return "unknown";
  }

  const version = isIP(ip);

  if (version === 4) {
    return ip;
  }

  if (version === 6) {
    try {
      const normalized = new URL(
        `http://[${ip}]/`
      ).hostname.slice(1, -1);

      return normalized;
    } catch {
      return "unknown";
    }
  }

  return "unknown";
}

export async function getSearchClientId(
  request: NextRequest,
  secret: string
): Promise<string> {

  if (!secret || secret.length < 32) {
    throw new Error(
      "Search identity secret is not configured."
    );
  }

  const ip = normalizeClientIp(
    request.headers.get("cf-connecting-ip")
  );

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
    encoder.encode(ip)
  );

  return Array.from(new Uint8Array(signature))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}
