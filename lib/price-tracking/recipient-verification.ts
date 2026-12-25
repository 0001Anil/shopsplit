import { createClient } from "@supabase/supabase-js";

import type { getCachedProducts } from "../products/cache";
import type { RecipientVerification } from "./delivery-orchestrator";

type Database = Parameters<typeof getCachedProducts>[0];

export function createRecipientVerifier(
  db: Database,
  supabaseUrl: string,
  serverSecret: string,
  fetcher: typeof fetch = fetch
) {
  if (
    !supabaseUrl?.trim() ||
    !serverSecret?.trim()
  ) {
    throw new Error(
      "Recipient verification is not configured."
    );
  }

  const url = new URL(supabaseUrl);

  if (
    url.protocol !== "https:" ||
    url.hostname !== "rhhxzfpzfqufmrujdedd.supabase.co" ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid authentication endpoint.");
  }

  const supabase = createClient(
    supabaseUrl,
    serverSecret,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      },
      global: {
        fetch: (input, init) => fetcher(input, {
          ...init,
          signal: AbortSignal.timeout(10000),
          redirect: "error"
        })
      }
    }
  );

  return async function verifyRecipient(
    watchId: string,
    email: string
  ): Promise<RecipientVerification> {

    try {
      const record = await db.prepare(`
        SELECT
          w.user_id,
          u.email,
          u.email_verified
        FROM price_watches w
        INNER JOIN users u
          ON u.id = w.user_id
        WHERE w.id = ?
          AND w.active = 1
          AND w.notifications_enabled = 1
          AND COALESCE((
            SELECT active FROM admin_actions
            WHERE kind = 'account_suspended' AND target_user_id = w.user_id
            ORDER BY id DESC LIMIT 1
          ), 0) = 0
      `).bind(watchId).first<{
        user_id: string;
        email: string;
        email_verified: number;
      }>();

      if (
        !record ||
        record.email_verified !== 1 ||
        record.email !== email
      ) {
        return "rejected";
      }

      const { data, error } =
        await supabase.auth.admin.getUserById(
          record.user_id
        );

      if (error) {
        if (
          error.status === 404 &&
          error.code === "user_not_found"
        ) {
          return "rejected";
        }

        return "unavailable";
      }

      const user = data?.user;

      if (
        !user ||
        user.id !== record.user_id ||
        user.email !== email ||
        !user.email_confirmed_at
      ) {
        return "rejected";
      }

      if (user.banned_until) {
        const bannedUntil = Date.parse(
          user.banned_until
        );

        if (!Number.isFinite(bannedUntil)) {
          return "unavailable";
        }

        if (bannedUntil > Date.now()) {
          return "rejected";
        }
      }

      return "verified";

    } catch {
      return "unavailable";
    }
  };
}
