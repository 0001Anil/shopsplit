-- ShopSplit Phase 45.18
-- Add shopping search and comparison infrastructure.
-- Existing authentication and wallet tables are unchanged.

CREATE TABLE IF NOT EXISTS product_details_cache (
    cache_key TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS search_cache (
    cache_key TEXT PRIMARY KEY,
    query TEXT NOT NULL,
    provider TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS search_locks (
    lock_key TEXT PRIMARY KEY,
    owner_token TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS search_rate_limits (
    rate_key TEXT PRIMARY KEY,
    request_count INTEGER NOT NULL DEFAULT 0,
    window_started_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_details_cache_expiry
ON product_details_cache(expires_at);

CREATE INDEX IF NOT EXISTS idx_search_cache_expiry
ON search_cache(expires_at);

CREATE INDEX IF NOT EXISTS idx_search_locks_expiry
ON search_locks(expires_at);

CREATE INDEX IF NOT EXISTS idx_search_rate_limits_expiry
ON search_rate_limits(expires_at);
