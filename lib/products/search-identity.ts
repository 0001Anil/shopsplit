import type { NextRequest } from "next/server";

export async function getSearchClientId(
  request: NextRequest,
  secret: string
): Promise<string> {
  if (!secret || secret.length < 32) {
    throw new Error("Search identity secret is not configured.");
  }

  const ip =
    request.headers.get("cf-connecting-ip")?.trim() ||
    "unknown";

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
