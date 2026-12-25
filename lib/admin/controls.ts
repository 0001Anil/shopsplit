export function getAdminIds(env: CloudflareEnv): string[] {
  const value = (env as CloudflareEnv & { SHOP_SPLIT_ADMIN_USER_IDS?: string })
    .SHOP_SPLIT_ADMIN_USER_IDS;
  return value?.split(",").map(id => id.trim()).filter(Boolean) ?? [];
}

export async function getLiveShoppingPaused(db: D1Database) {
  const active = await db.prepare(`
    SELECT active FROM admin_actions
    WHERE kind = 'live_shopping_paused' AND target_user_id IS NULL
    ORDER BY id DESC LIMIT 1
  `).first<number>("active");
  return active === 1;
}

export type AdminChange =
  | { kind: "account_suspended"; targetUserId: string; active: boolean }
  | { kind: "live_shopping_paused"; targetUserId: null; active: boolean };

export async function recordAdminChange(db: D1Database, actorId: string, change: AdminChange) {
  const active = Number(change.active);
  const result = await db.prepare(`
    INSERT INTO admin_actions (actor_user_id, target_user_id, kind, active)
    SELECT ?, ?, ?, ?
    WHERE (? IS NULL OR EXISTS (SELECT 1 FROM users WHERE id = ?))
      AND COALESCE((
        SELECT active FROM admin_actions WHERE kind = ? AND target_user_id IS ?
        ORDER BY id DESC LIMIT 1
      ), 0) <> ?
  `).bind(
    actorId, change.targetUserId, change.kind, active,
    change.targetUserId, change.targetUserId, change.kind, change.targetUserId, active,
  ).run();
  return result.meta.changes === 1;
}
