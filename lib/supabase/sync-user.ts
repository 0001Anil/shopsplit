import type { User } from "@supabase/supabase-js";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies } from "next/headers";
import { getAdminIds } from "../admin/controls";
import { referralCookie, rewardVerification } from "../giftcards/referrals";

function readAccount(db: D1Database, userId: string) {
  return db.prepare(`
    SELECT u.id, u.name, u.email, u.email_verified,
      EXISTS(SELECT 1 FROM wallets WHERE user_id = u.id) AS has_wallet,
      COALESCE((SELECT active FROM admin_actions
        WHERE kind = 'account_suspended' AND target_user_id = u.id
        ORDER BY id DESC LIMIT 1), 0) AS suspended,
      CASE WHEN p.welcome_coins > 0 AND NOT EXISTS(
        SELECT 1 FROM splitcoin_grants WHERE kind = 'welcome' AND reference_id = u.id
      ) THEN p.welcome_coins ELSE 0 END AS welcome_coins,
      CASE WHEN p.referral_coins > 0 AND NOT EXISTS(
        SELECT 1 FROM splitcoin_referrals WHERE referred_id = u.id
      ) THEN p.referral_coins ELSE 0 END AS referral_coins
    FROM users u
    LEFT JOIN giftcard_policy p ON p.id = (SELECT id FROM giftcard_policy ORDER BY id DESC LIMIT 1)
    WHERE u.id = ?
  `).bind(userId).first<{
    id: string; name: string; email: string; email_verified: number; has_wallet: number;
    suspended: number; welcome_coins: number; referral_coins: number;
  }>();
}

export async function syncUser(user: User) {
  if (!user.id || !user.email || !user.email_confirmed_at) {
    throw new Error("Verified user required.");
  }

  const { env } = await getCloudflareContext({ async: true });
  const db = env.DB;
  let account = await readAccount(db, user.id);

  if (!account || !account.has_wallet) {
    const rawName = user.user_metadata?.full_name;
    const name = typeof rawName === "string"
      ? rawName.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 80) || "ShopSplit User"
      : "ShopSplit User";
    await db.batch([
      db.prepare(`INSERT INTO users (id, name, email, email_verified, password_hash)
        VALUES (?, ?, ?, 1, NULL) ON CONFLICT(id) DO NOTHING
      `).bind(user.id, name, user.email.trim().toLowerCase()),
      db.prepare(`INSERT INTO wallets (user_id, available_points, pending_points, redeemed_points)
        VALUES (?, 0, 0, 0) ON CONFLICT(user_id) DO NOTHING
      `).bind(user.id),
    ]);
    account = await readAccount(db, user.id);
    if (!account) throw new Error("Unable to load ShopSplit account.");
  }

  const suspended = account.suspended === 1;
  const verified = account.email_verified === 1;
  if (verified && !suspended && (account.welcome_coins || account.referral_coins)) {
    try {
      const token = account.referral_coins ? (await cookies()).get(referralCookie)?.value ?? "" : "";
      if (account.welcome_coins || token) {
        const secret = (env as CloudflareEnv & { SEARCH_IDENTITY_SECRET?: string }).SEARCH_IDENTITY_SECRET ?? "";
        await rewardVerification(db, user.id, user.created_at, token, secret, account);
      }
    } catch {
      console.error("SplitCoins verification rewards could not be recorded.");
    }
  }

  const adminIds = getAdminIds(env);
  const profile = { id: account.id, name: account.name, email: account.email };
  return { db, userId: profile.id, profile, verified, suspended, adminIds, isAdmin: adminIds.includes(user.id) };
}
