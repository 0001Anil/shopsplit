CREATE TABLE IF NOT EXISTS public_prices (
  slug TEXT NOT NULL,
  day INTEGER NOT NULL,
  store TEXT NOT NULL,
  price REAL NOT NULL CHECK(price > 0),
  observed INTEGER NOT NULL,
  PRIMARY KEY(slug,day,store)
) WITHOUT ROWID;
