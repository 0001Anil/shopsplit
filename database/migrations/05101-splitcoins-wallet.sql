CREATE TABLE IF NOT EXISTS reward_transactions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id),
    store TEXT NOT NULL,
    points INTEGER NOT NULL CHECK (points > 0),
    reference_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (store, reference_id)
);

CREATE INDEX IF NOT EXISTS idx_reward_transactions_user_recent
    ON reward_transactions (user_id, created_at DESC, id DESC);
