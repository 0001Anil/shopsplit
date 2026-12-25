import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { referralAge, referralCodePattern, referralCookie, referralToken } from "../../../lib/giftcards/referrals";

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const response = NextResponse.redirect(new URL("/register", request.url));
  response.headers.set("Cache-Control", "private, no-store");
  const { code } = await params;
  if (!referralCodePattern.test(code) || request.cookies.has(referralCookie)) return response;
  const { env } = await getCloudflareContext({ async: true });
  const secret = (env as CloudflareEnv & { SEARCH_IDENTITY_SECRET?: string }).SEARCH_IDENTITY_SECRET ?? "";
  if (secret.length < 32) return response;
  const exists = await env.DB.prepare("SELECT code FROM referral_codes WHERE code = ?").bind(code).first();
  if (!exists) return response;
  response.cookies.set(referralCookie, await referralToken(code, secret), {
    httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: referralAge,
  });
  return response;
}
