
import type { User } from "@supabase/supabase-js";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function syncUser(user: User) {
  if (!user.id || !user.email || !user.email_confirmed_at) {
    throw new Error("Verified user required.");
  }

  const email = user.email.trim().toLowerCase();

  const rawName = user.user_metadata?.full_name;

  const name =
    typeof rawName === "string" && rawName.trim()
      ? rawName
          .replace(/[\u0000-\u001F\u007F]/g, "")
          .trim()
          .slice(0, 80) || "ShopSplit User"
      : "ShopSplit User";

  const { env } = await getCloudflareContext({
    async: true,
  });

  const db = (env as CloudflareEnv).DB;

  await db.batch([
    db.prepare(`
      INSERT INTO users (
        id,
        name,
        email,
        email_verified,
        password_hash
      )
      VALUES (?, ?, ?, 1, NULL)
      ON CONFLICT(id) DO NOTHING
    `).bind(user.id, name, email),

    db.prepare(`
      INSERT INTO wallets (
        user_id,
        available_points,
        pending_points,
        redeemed_points
      )
      VALUES (?, 0, 0, 0)
      ON CONFLICT(user_id) DO NOTHING
    `).bind(user.id),
  ]);

  return {
    success: true,
    userId: user.id,
  };
}
