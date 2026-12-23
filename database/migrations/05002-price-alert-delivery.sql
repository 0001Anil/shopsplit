ALTER TABLE price_alerts
ADD COLUMN processing_token TEXT;

ALTER TABLE price_alerts
ADD COLUMN processing_started_at INTEGER;

ALTER TABLE price_alerts
ADD COLUMN next_attempt_at INTEGER NOT NULL DEFAULT 0;

ALTER TABLE price_alerts
ADD COLUMN first_attempt_at INTEGER;

ALTER TABLE price_alerts
ADD COLUMN provider_message_id TEXT;

ALTER TABLE price_alerts
ADD COLUMN last_error TEXT;

ALTER TABLE price_alerts
ADD COLUMN delivery_payload TEXT;

CREATE INDEX IF NOT EXISTS idx_price_alerts_delivery
ON price_alerts(status, next_attempt_at, created_at);

CREATE INDEX IF NOT EXISTS idx_price_alerts_processing
ON price_alerts(status, processing_started_at);