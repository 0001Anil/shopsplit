import { createClient } from "../supabase/server";
import { syncUser } from "../supabase/sync-user";

export async function requireUser() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user?.id || !data.user.email_confirmed_at) {
    return null;
  }

  const account = await syncUser(data.user);
  return account.verified && !account.suspended ? account : null;
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  return origin === new URL(request.url).origin;
}
