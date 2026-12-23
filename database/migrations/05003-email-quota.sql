CREATE TABLE IF NOT EXISTS email_delivery_quota (
  period_key TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
    CHECK(attempts >= 0),
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_quota_expiry
ON email_delivery_quota(expires_at);