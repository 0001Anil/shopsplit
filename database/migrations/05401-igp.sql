CREATE TABLE IF NOT EXISTS igp_clicks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  rate INTEGER NOT NULL CHECK(rate BETWEEN 1 AND 200),
  campaign INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS igp_click_age ON igp_clicks(created_at);
CREATE TABLE IF NOT EXISTS igp_sync (
  campaign INTEGER PRIMARY KEY,
  since INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS igp_sales (
  ref TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  points INTEGER NOT NULL CHECK(points >= 0),
  version INTEGER NOT NULL
);

-- Each API snapshot is applied atomically, including any balance correction.
CREATE TRIGGER IF NOT EXISTS igp_first AFTER INSERT ON igp_sales WHEN NEW.points > 0
BEGIN
  INSERT INTO reward_transactions(id,user_id,store,points,reference_id,status)
    VALUES('igp:' || NEW.ref,NEW.user_id,'IGP',NEW.points,NEW.ref,'approved');
  UPDATE wallets SET available_points = available_points + max(0, NEW.points -
    COALESCE((SELECT points FROM splitcoin_debts WHERE user_id=NEW.user_id),0)),
    updated_at=CURRENT_TIMESTAMP WHERE user_id=NEW.user_id;
  UPDATE splitcoin_debts SET points=max(0,points-NEW.points) WHERE user_id=NEW.user_id;
END;

CREATE TRIGGER IF NOT EXISTS igp_adjust AFTER UPDATE ON igp_sales WHEN NEW.points <> OLD.points
BEGIN
  INSERT INTO reward_transactions(id,user_id,store,points,reference_id,status)
    SELECT 'igp:' || NEW.ref,NEW.user_id,'IGP',NEW.points,NEW.ref,'approved' WHERE NEW.points>0
    ON CONFLICT(store,reference_id) DO UPDATE SET points=excluded.points,status='approved';
  UPDATE reward_transactions SET status='rejected'
    WHERE store='IGP' AND reference_id=NEW.ref AND NEW.points=0;
  INSERT INTO splitcoin_debts(user_id,points)
    SELECT NEW.user_id,max(0,OLD.points-NEW.points-available_points)
    FROM wallets WHERE user_id=NEW.user_id AND NEW.points<OLD.points
    ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points;
  UPDATE wallets SET available_points = max(0,available_points + NEW.points - OLD.points -
    min(max(0,NEW.points-OLD.points),COALESCE((SELECT points FROM splitcoin_debts WHERE user_id=NEW.user_id),0))),
    updated_at=CURRENT_TIMESTAMP WHERE user_id=NEW.user_id;
  UPDATE splitcoin_debts SET points=max(0,points-max(0,NEW.points-OLD.points)) WHERE user_id=NEW.user_id;
END;
