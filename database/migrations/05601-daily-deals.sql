CREATE TABLE IF NOT EXISTS daily_deal_jobs (
 day INTEGER NOT NULL,
 category TEXT NOT NULL,
 task_id TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'claimed',
 updated_at INTEGER NOT NULL,
 offers TEXT,
 PRIMARY KEY(day, category)
) WITHOUT ROWID;
