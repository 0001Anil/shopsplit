import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  calculateCheckoutOptions, compareWithHistory, indiaDate, parsePercent, parseRupees,
} from "../lib/price-tools/calculations.ts";
import { getTargetHits } from "../lib/price-tracking/target-hits.ts";

test("checkout options apply caps and distinguish payment from cashback", () => {
  assert.equal(parseRupees("₹ 1,23,456.78"), 12345678);
  assert.equal(parseRupees("1,23"), null);
  assert.equal(parsePercent("100.01"), null);
  const checkout = {
    price: 100000, shipping: 5000, fees: 2000,
    coupon: { kind: "fixed", value: 20000, minSpend: 100000, cap: null },
    bank: { kind: "percent", value: 1000, minSpend: 80000, cap: 6000, delivery: "cashback" },
    canStack: true,
  };
  const results = calculateCheckoutOptions(checkout);
  assert.deepEqual(results.at(-1), {
    id: "combined", couponSavings: 20000, instantBankSavings: 0, cashback: 6000, payNow: 87000, effective: 81000,
  });
  assert.equal(calculateCheckoutOptions({ ...checkout, canStack: false }).at(-1).id, "bank");
  assert.equal(calculateCheckoutOptions({ ...checkout, bank: { ...checkout.bank, minSpend: 80001 } }).at(-1).id, "bank");
  assert.equal(calculateCheckoutOptions({ ...checkout, bank: { ...checkout.bank, delivery: "instant" } }).at(-1).payNow, 81000);
});

test("discount history uses distinct earlier India dates and ignores old or invalid observations", () => {
  const today = indiaDate(Date.parse("2026-12-23T19:00:00Z"));
  assert.equal(today, "2026-12-24");
  const prices = [
    { day: "2026-12-23", paise: 50000 }, { day: "2026-12-23", paise: 40000 },
    { day: "2026-12-22", paise: 30000 }, { day: "2026-12-21", paise: 60000 },
    { day: "2026-12-24", paise: 100 }, { day: "2026-09-01", paise: 100 },
    { day: "2026-11-31", paise: 100 },
  ];
  assert.deepEqual(compareWithHistory(35000, prices, today), { daysObserved: 3, median: 40000, low: 30000, difference: 5000 });
  assert.deepEqual(compareWithHistory(35000, prices.slice(0, 3), today), { daysObserved: 2, median: null, low: null });
});

test("watchlist alerts use the latest valid observation and stay scoped to the owner's active watches", async () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES ('alice'), ('bob');");
    sqlite.exec(readFileSync(new URL("../database/migrations/05001-price-tracking.sql", import.meta.url), "utf8"));
    const now = Date.parse("2026-12-24T12:00:00Z");
    const insertWatch = sqlite.prepare(`INSERT INTO price_watches
      (id, user_id, product_id, retailer, title, product_url, initial_price, target_price, active, created_at, updated_at)
      VALUES (?, ?, ?, 'Store', 'Item', 'https://example.com', 200, 100, ?, ?, ?)`);
    for (const id of ["met", "rebounded", "paused", "stale", "changed", "wrong-store", "currency", "future", "other-user"]) {
      insertWatch.run(id, id === "other-user" ? "bob" : "alice", id, id === "paused" ? 0 : 1,
        now - 172800000, now - (id === "changed" ? 5 : 172800000));
    }
    const insertPrice = sqlite.prepare("INSERT INTO price_observations VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const [product, age, price, source, retailer, currency] of [
      ["met", 100, 100], ["met", 50, 200, "synthetic"],
      ["rebounded", 100, 80], ["rebounded", 50, 140], ["paused", 100, 80],
      ["stale", 86400001, 80], ["changed", 100, 80], ["wrong-store", 100, 80, "serpapi", "Different store"],
      ["currency", 100, 80, "serpapi", "Store", "USD"], ["future", -10, 80], ["other-user", 100, 80],
    ]) {
      insertPrice.run(`${product}-${age}`, product, retailer ?? "Store", price, currency ?? "INR", source ?? "serpapi", now - age);
    }
    const db = {
      prepare: sql => ({ bind: (user, cutoff, ceiling) => ({ all: async () => ({
        results: sqlite.prepare(sql).all({ "?1": user, "?2": cutoff, "?3": ceiling }),
      }) }) }),
    };
    const hits = await getTargetHits(db, "alice", now);
    assert.deepEqual(hits.map(row => ({ ...row })), [{ watch_id: "met", price: 100, observed_at: now - 100 }]);
    assert.deepEqual((await getTargetHits(db, "bob", now)).map(row => row.watch_id), ["other-user"]);
  } finally {
    sqlite.close();
  }
});
