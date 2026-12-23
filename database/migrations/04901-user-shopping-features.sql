CREATE TABLE IF NOT EXISTS wishlists (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    retailer TEXT NOT NULL,
    title TEXT NOT NULL,
    price REAL CHECK (price IS NULL OR price >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    image_url TEXT,
    product_url TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, retailer, product_id)
);

CREATE INDEX IF NOT EXISTS idx_wishlists_user
ON wishlists(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    query TEXT NOT NULL,
    normalized_query TEXT NOT NULL,
    search_count INTEGER NOT NULL DEFAULT 1
        CHECK (search_count >= 1),
    created_at INTEGER NOT NULL,
    last_searched_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, normalized_query)
);

CREATE INDEX IF NOT EXISTS idx_search_history_user
ON search_history(user_id, last_searched_at DESC);