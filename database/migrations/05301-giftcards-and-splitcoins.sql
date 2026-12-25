CREATE TABLE IF NOT EXISTS giftcard_policy (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  changed_by TEXT NOT NULL REFERENCES users(id),
  sales_enabled INTEGER NOT NULL CHECK(sales_enabled IN (0,1)),
  earn_per_100 INTEGER NOT NULL CHECK(earn_per_100 BETWEEN 0 AND 10000),
  redeem_paise INTEGER NOT NULL CHECK(redeem_paise BETWEEN 0 AND 10000),
  redeem_percent INTEGER NOT NULL CHECK(redeem_percent BETWEEN 0 AND 90),
  hold_days INTEGER NOT NULL CHECK(hold_days BETWEEN 1 AND 90),
  welcome_coins INTEGER NOT NULL CHECK(welcome_coins BETWEEN 0 AND 10000),
  referral_coins INTEGER NOT NULL CHECK(referral_coins BETWEEN 0 AND 10000 AND referral_coins % 2 = 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS giftcard_products (
  id TEXT PRIMARY KEY NOT NULL,
  supplier_id INTEGER NOT NULL CHECK(supplier_id > 0),
  brand TEXT NOT NULL,
  face_paise INTEGER NOT NULL CHECK(face_paise BETWEEN 100 AND 1000000),
  terms_url TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  changed_by TEXT NOT NULL REFERENCES users(id),
  UNIQUE(supplier_id, face_paise)
);

CREATE TABLE IF NOT EXISTS giftcard_orders (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES giftcard_products(id),
  supplier_id INTEGER NOT NULL,
  brand TEXT NOT NULL,
  email TEXT NOT NULL,
  face_paise INTEGER NOT NULL CHECK(face_paise > 0),
  pay_paise INTEGER NOT NULL CHECK(pay_paise > 0 AND pay_paise <= face_paise),
  coins_used INTEGER NOT NULL CHECK(coins_used >= 0),
  coins_earned INTEGER NOT NULL CHECK(coins_earned >= 0),
  hold_days INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  state TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK(state IN (
    'awaiting_payment','paid','issuing','delivered','cancelled','review','refunded'
  )),
  reward_state TEXT NOT NULL DEFAULT 'none' CHECK(reward_state IN ('none','pending','earned','reversed')),
  link_id TEXT UNIQUE,
  checkout_url TEXT,
  terms_url TEXT NOT NULL,
  payment_id TEXT UNIQUE,
  supplier_order_id TEXT,
  issuance_started INTEGER NOT NULL DEFAULT 0 CHECK(issuance_started IN (0,1)),
  coins_returned INTEGER NOT NULL DEFAULT 0 CHECK(coins_returned IN (0,1)),
  expires_at INTEGER NOT NULL,
  release_at INTEGER,
  next_check INTEGER NOT NULL,
  checked_at INTEGER,
  review_reason TEXT,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(user_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_giftcard_orders_work ON giftcard_orders(mode, next_check, state);
CREATE INDEX IF NOT EXISTS idx_giftcard_orders_user ON giftcard_orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS giftcard_payment_holds (
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  payment_id TEXT NOT NULL,
  PRIMARY KEY(mode, payment_id)
);

CREATE TABLE IF NOT EXISTS splitcoin_debts (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  points INTEGER NOT NULL CHECK(points >= 0)
);

CREATE TABLE IF NOT EXISTS referral_codes (
  code TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS splitcoin_referrals (
  referred_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  referrer_id TEXT NOT NULL REFERENCES users(id),
  half_points INTEGER NOT NULL CHECK(half_points > 0),
  CHECK(referred_id <> referrer_id)
);

CREATE TABLE IF NOT EXISTS splitcoin_grants (
  kind TEXT NOT NULL CHECK(kind IN ('welcome','referral_verified','referral_purchase')),
  reference_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  order_id TEXT REFERENCES giftcard_orders(id),
  points INTEGER NOT NULL CHECK(points > 0),
  reversed INTEGER NOT NULL DEFAULT 0 CHECK(reversed IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(kind, reference_id)
);

CREATE INDEX IF NOT EXISTS idx_splitcoin_grants_user ON splitcoin_grants(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_splitcoin_grants_order ON splitcoin_grants(order_id);

CREATE TRIGGER IF NOT EXISTS splitcoin_credit_grant AFTER INSERT ON splitcoin_grants
BEGIN
  UPDATE wallets SET available_points = available_points + max(0, NEW.points - COALESCE((
    SELECT points FROM splitcoin_debts WHERE user_id = NEW.user_id
  ), 0)), updated_at = CURRENT_TIMESTAMP WHERE user_id = NEW.user_id;
  UPDATE splitcoin_debts SET points = max(0, points - NEW.points) WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER IF NOT EXISTS splitcoin_reverse_grant AFTER UPDATE OF reversed ON splitcoin_grants
WHEN OLD.reversed = 0 AND NEW.reversed = 1
BEGIN
  INSERT INTO splitcoin_debts (user_id, points)
  SELECT NEW.user_id, max(0, NEW.points - available_points) FROM wallets WHERE user_id = NEW.user_id
  ON CONFLICT(user_id) DO UPDATE SET points = points + excluded.points;
  UPDATE wallets SET available_points = max(0, available_points - NEW.points), updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER IF NOT EXISTS splitcoin_referral_verified AFTER INSERT ON splitcoin_referrals
BEGIN
  INSERT INTO splitcoin_grants (kind, reference_id, user_id, points)
  VALUES ('referral_verified', NEW.referred_id, NEW.referrer_id, NEW.half_points);
END;

CREATE TRIGGER IF NOT EXISTS giftcard_reserve_points AFTER INSERT ON giftcard_orders
WHEN NEW.coins_used > 0
BEGIN
  UPDATE wallets SET available_points = available_points - NEW.coins_used, updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id AND available_points >= NEW.coins_used
    AND NOT EXISTS (SELECT 1 FROM splitcoin_debts WHERE user_id = NEW.user_id AND points > 0);
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'Insufficient SplitCoins') END;
END;

CREATE TRIGGER IF NOT EXISTS giftcard_restore_reservation AFTER UPDATE OF coins_returned ON giftcard_orders
WHEN OLD.coins_returned = 0 AND NEW.coins_returned = 1 AND NEW.coins_used > 0
BEGIN
  UPDATE wallets SET available_points = available_points + NEW.coins_used,
    redeemed_points = redeemed_points - CASE WHEN NEW.release_at IS NULL THEN 0 ELSE NEW.coins_used END,
    updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER IF NOT EXISTS giftcard_record_delivery AFTER UPDATE OF state ON giftcard_orders
WHEN OLD.state = 'issuing' AND NEW.state = 'delivered'
BEGIN
  UPDATE wallets SET pending_points = pending_points + NEW.coins_earned,
    redeemed_points = redeemed_points + NEW.coins_used, updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER IF NOT EXISTS giftcard_release_reward AFTER UPDATE OF reward_state ON giftcard_orders
WHEN OLD.reward_state = 'pending' AND NEW.reward_state = 'earned'
BEGIN
  UPDATE wallets SET pending_points = pending_points - NEW.coins_earned,
    available_points = available_points + max(0, NEW.coins_earned - COALESCE((
      SELECT points FROM splitcoin_debts WHERE user_id = NEW.user_id
    ), 0)), updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id;
  UPDATE splitcoin_debts SET points = max(0, points - NEW.coins_earned) WHERE user_id = NEW.user_id;
  INSERT INTO splitcoin_grants (kind, reference_id, user_id, order_id, points)
  SELECT 'referral_purchase', referred_id, referrer_id, NEW.id, half_points
  FROM splitcoin_referrals WHERE referred_id = NEW.user_id
    AND COALESCE((SELECT active FROM admin_actions WHERE kind = 'account_suspended'
      AND target_user_id = referrer_id ORDER BY id DESC LIMIT 1), 0) = 0
  ON CONFLICT(kind, reference_id) DO NOTHING;
END;

CREATE TRIGGER IF NOT EXISTS giftcard_reverse_reward AFTER UPDATE OF reward_state ON giftcard_orders
WHEN OLD.reward_state IN ('pending','earned') AND NEW.reward_state = 'reversed'
BEGIN
  INSERT INTO splitcoin_debts (user_id, points)
  SELECT NEW.user_id, max(0, NEW.coins_earned - available_points) FROM wallets
  WHERE user_id = NEW.user_id AND OLD.reward_state = 'earned'
  ON CONFLICT(user_id) DO UPDATE SET points = points + excluded.points;
  UPDATE wallets SET pending_points = pending_points - CASE WHEN OLD.reward_state = 'pending' THEN NEW.coins_earned ELSE 0 END,
    available_points = max(0, available_points - CASE WHEN OLD.reward_state = 'earned' THEN NEW.coins_earned ELSE 0 END),
    updated_at = CURRENT_TIMESTAMP
  WHERE user_id = NEW.user_id;
  UPDATE splitcoin_grants SET reversed = 1 WHERE order_id = NEW.id AND reversed = 0;
END;
