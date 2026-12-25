import { getGiftcardPolicy } from "./config";
import { epoch } from "./orders";

export const referralCookie = "shopsplit_referral";
export const referralAge = 30 * 86400;
export const referralCodePattern = /^[a-f0-9]{32}$/;

async function referralKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function referralToken(code: string, secret: string) {
  const content = `${code}.${epoch()}`;
  const signature = await crypto.subtle.sign("HMAC", await referralKey(secret),
    new TextEncoder().encode(`shopsplit-referral:${content}`));
  return `${content}.${Array.from(new Uint8Array(signature), value => value.toString(16).padStart(2, "0")).join("")}`;
}

async function verifyToken(token: string, secret: string, createdAt: string) {
  const match = /^([a-f0-9]{32})\.(\d{10})\.([a-f0-9]{64})$/.exec(token);
  if (!match || secret.length < 32) return null;
  const [, code, timestamp, hex] = match;
  const at = Number(timestamp);
  const accountCreated = Math.floor(Date.parse(createdAt) / 1000);
  if (epoch() - at > referralAge || at > epoch() || !Number.isFinite(accountCreated) || accountCreated < at) return null;
  const signature = Uint8Array.from(hex.match(/.{2}/g), byte => Number.parseInt(byte, 16));
  const valid = await crypto.subtle.verify("HMAC", await referralKey(secret), signature,
    new TextEncoder().encode(`shopsplit-referral:${code}.${timestamp}`));
  return valid ? code : null;
}

export async function rewardVerification(
  db: D1Database, userId: string, createdAt: string, token: string, secret: string,
  rates?: { welcome_coins: number; referral_coins: number },
) {
  const policy = rates ?? await getGiftcardPolicy(db);
  const statements: D1PreparedStatement[] = [];
  if (policy.welcome_coins > 0) {
    statements.push(db.prepare(`INSERT INTO splitcoin_grants (kind, reference_id, user_id, points)
      SELECT 'welcome', id, id, ? FROM users WHERE id = ? AND email_verified = 1
      ON CONFLICT(kind, reference_id) DO NOTHING
    `).bind(policy.welcome_coins, userId));
  }
  if (policy.referral_coins > 0 && token) {
    const code = await verifyToken(token, secret, createdAt);
    if (code) statements.push(db.prepare(`INSERT INTO splitcoin_referrals (referred_id, referrer_id, half_points)
      SELECT ?, r.user_id, ? FROM referral_codes r
      JOIN users u ON u.id = r.user_id AND u.email_verified = 1
      WHERE r.code = ? AND r.user_id <> ?
        AND COALESCE((SELECT active FROM admin_actions WHERE kind = 'account_suspended'
             AND target_user_id = r.user_id ORDER BY id DESC LIMIT 1), 0) = 0
      ON CONFLICT(referred_id) DO NOTHING
    `).bind(userId, policy.referral_coins / 2, code, userId));
  }
  if (statements.length) await db.batch(statements);
}

export async function getReferralCode(db: D1Database, userId: string) {
  const read = db.prepare("SELECT code FROM referral_codes WHERE user_id = ?").bind(userId);
  const existing = await read.first<string>("code");
  if (existing) return existing;

  const created = await db.prepare(`INSERT INTO referral_codes (code, user_id) VALUES (?, ?)
    ON CONFLICT(user_id) DO NOTHING RETURNING code
  `).bind(crypto.randomUUID().replaceAll("-", ""), userId).first<string>("code");
  return created ?? read.first<string>("code");
}
