-- Keep points as the confirmed balance so existing credits remain intact.
ALTER TABLE igp_sales ADD COLUMN pending INTEGER NOT NULL DEFAULT 0
  CHECK(pending >= 0 AND (pending = 0 OR points = 0));

CREATE TRIGGER igp_pending_first AFTER INSERT ON igp_sales WHEN NEW.pending > 0
BEGIN
  INSERT INTO reward_transactions(id,user_id,store,points,reference_id,status)
    VALUES('igp:' || NEW.ref,NEW.user_id,'IGP',NEW.pending,NEW.ref,'pending');
  UPDATE wallets SET pending_points=pending_points+NEW.pending,updated_at=CURRENT_TIMESTAMP
    WHERE user_id=NEW.user_id;
END;

-- Replace the paid-only adjustment trigger so status and both balances change together.
DROP TRIGGER igp_adjust;
CREATE TRIGGER igp_adjust AFTER UPDATE ON igp_sales
WHEN NEW.points <> OLD.points OR NEW.pending <> OLD.pending
BEGIN
  INSERT INTO reward_transactions(id,user_id,store,points,reference_id,status)
    SELECT 'igp:' || NEW.ref,NEW.user_id,'IGP',NEW.points+NEW.pending,NEW.ref,
      CASE WHEN NEW.pending>0 THEN 'pending' ELSE 'approved' END
    WHERE NEW.points+NEW.pending>0
    ON CONFLICT(store,reference_id) DO UPDATE SET points=excluded.points,status=excluded.status;
  UPDATE reward_transactions SET status='rejected'
    WHERE store='IGP' AND reference_id=NEW.ref AND NEW.points+NEW.pending=0;
  INSERT INTO splitcoin_debts(user_id,points)
    SELECT NEW.user_id,max(0,OLD.points-NEW.points-available_points)
    FROM wallets WHERE user_id=NEW.user_id AND NEW.points<OLD.points
    ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points;
  UPDATE wallets SET pending_points=pending_points+NEW.pending-OLD.pending,
    available_points=max(0,available_points+NEW.points-OLD.points-
      min(max(0,NEW.points-OLD.points),COALESCE((SELECT points FROM splitcoin_debts WHERE user_id=NEW.user_id),0))),
    updated_at=CURRENT_TIMESTAMP WHERE user_id=NEW.user_id;
  UPDATE splitcoin_debts SET points=max(0,points-max(0,NEW.points-OLD.points)) WHERE user_id=NEW.user_id;
END;
