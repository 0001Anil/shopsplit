import { createClient } from "../supabase/server";
import { syncUser } from "../supabase/sync-user";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function requireUser() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user?.id || !data.user.email_confirmed_at) {
    return null;
  }

  await syncUser(data.user);

  const { env } = await getCloudflareContext({
    async: true,
  });

  const user = await env.DB.prepare(`
    SELECT id
    FROM users
    WHERE id = ?
      AND email_verified = 1
  `)
    .bind(data.user.id)
    .first<{ id: string }>();

  if (!user) {
    return null;
  }

  return {
    userId: user.id,
    db: env.DB,
  };
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  return origin === new URL(request.url).origin;
}