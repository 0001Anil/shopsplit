import "./register-typescript.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const { placeGiftcardOrder } = await import("../lib/giftcards/orders.ts");
const { referralToken, rewardVerification } = await import("../lib/giftcards/referrals.ts");

function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email_verified INTEGER);
    CREATE TABLE wallets(user_id TEXT PRIMARY KEY, available_points INTEGER,updated_at TEXT);
    INSERT INTO users VALUES ('a',1),('b',1),('c',0);
    INSERT INTO wallets VALUES ('a',0,NULL),('b',0,NULL),('c',0,NULL);`);
  for (const file of ["05101-splitcoins-wallet","05201-admin-and-account-settings","05301-giftcards-and-splitcoins"]) {
    sql.exec(readFileSync(new URL("../database/migrations/"+file+".sql", import.meta.url),"utf8"));
  }
  const db = {
    prepare: query => ({ bind: (...args) => ({
      run: () => sql.prepare(query).run(...args),
      first: () => sql.prepare(query).get(...args)
    }) }),
    batch(items) {
      sql.exec("BEGIN");
      try { items.forEach(item => item.run()); sql.exec("COMMIT"); }
      catch (e) { sql.exec("ROLLBACK"); throw e; }
    }
  };
  return { sql, db, balance: id => sql.prepare("SELECT available_points FROM wallets WHERE user_id=?").get(id).available_points };
}

test("welcome bonus only credits a verified account once", async () => {
  const {db,balance} = fixture();
  for (const id of ["a","a","c"]) await rewardVerification(db,id,new Date().toISOString(),"","",
    { welcome_coins: 10, referral_coins: 0 });
  assert.equal(balance("a"),10);
  assert.equal(balance("c"),0);
});

test("verified referral credits the inviter once and excludes self referrals", async () => {
  const {sql,db,balance} = fixture();
  const secret = "x".repeat(32);
  const code = "a".repeat(32);
  sql.prepare("INSERT INTO referral_codes VALUES (?, 'a')").run(code);
  const token = await referralToken(code, secret);
  for (const id of ["a","b","b"]) await rewardVerification(db,id,new Date().toISOString(),token,secret,
    { welcome_coins: 0, referral_coins: 20 });
  assert.equal(balance("a"),10);
  assert.equal(balance("b"),0);
});

test("new orders cannot bypass the redemption pause", async () => {
  const {db} = fixture();
  for (const [useCoins,used] of [[true,1],[false,1],[true,0]]) {
    await assert.rejects(placeGiftcardOrder(db,"a",{}, {requestId:"new",useCoins,used}),/coming soon/);
  }
});
