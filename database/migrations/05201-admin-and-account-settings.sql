CREATE TABLE IF NOT EXISTS admin_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id TEXT NOT NULL REFERENCES users(id),
    target_user_id TEXT REFERENCES users(id),
    kind TEXT NOT NULL CHECK (kind IN ('account_suspended', 'live_shopping_paused')),
    active INTEGER NOT NULL CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (kind = 'account_suspended' AND target_user_id IS NOT NULL)
        OR (kind = 'live_shopping_paused' AND target_user_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_admin_actions_state
    ON admin_actions(kind, target_user_id, id DESC);

CREATE TABLE IF NOT EXISTS account_preferences (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    save_search_history INTEGER NOT NULL CHECK (save_search_history IN (0, 1))
);
