CREATE TABLE IF NOT EXISTS price_watches (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    retailer TEXT NOT NULL,
    title TEXT NOT NULL,
    image_url TEXT,
    product_url TEXT NOT NULL,
    initial_price REAL NOT NULL CHECK(initial_price >= 0),
    target_price REAL NOT NULL CHECK(target_price > 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
    notifications_enabled INTEGER NOT NULL DEFAULT 0
        CHECK(notifications_enabled IN (0,1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, retailer, product_id)
);

CREATE INDEX IF NOT EXISTS idx_price_watches_user
ON price_watches(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_watches_product
ON price_watches(retailer, product_id, active);

CREATE TABLE IF NOT EXISTS price_observations (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    retailer TEXT NOT NULL,
    price REAL NOT NULL CHECK(price >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    source TEXT NOT NULL,
    observed_at INTEGER NOT NULL,
    UNIQUE(retailer, product_id, observed_at)
);

CREATE INDEX IF NOT EXISTS idx_price_observations_product
ON price_observations(retailer, product_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS price_alerts (
    id TEXT PRIMARY KEY,
    watch_id TEXT NOT NULL,
    observation_id TEXT NOT NULL,
    observed_price REAL NOT NULL CHECK(observed_price >= 0),
    target_price REAL NOT NULL CHECK(target_price > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending','processing','sent','failed','cancelled')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
    created_at INTEGER NOT NULL,
    sent_at INTEGER,
    FOREIGN KEY(watch_id) REFERENCES price_watches(id) ON DELETE CASCADE,
    FOREIGN KEY(observation_id) REFERENCES price_observations(id),
    UNIQUE(watch_id, observation_id)
);

CREATE INDEX IF NOT EXISTS idx_price_alerts_status
ON price_alerts(status, created_at);