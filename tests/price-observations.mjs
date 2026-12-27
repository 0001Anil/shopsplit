import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordPriceObservations } from "../lib/price-tracking/observations.ts";

const sqlite = new DatabaseSync(":memory:");

sqlite.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE users (id TEXT PRIMARY KEY);
`);

sqlite.exec(
  readFileSync(
    "database/migrations/05001-price-tracking.sql",
    "utf8"
  )
);

const db = {
  prepare(sql) {
    return {
      bind(...params) {
        return {
          async all() {
            return { results: sqlite.prepare(sql).all(...params) };
          },
          async run() {
            const result = sqlite.prepare(sql).run(...params);
            return {
              success: true,
              meta: { changes: Number(result.changes) }
            };
          }
        };
      }
    };
  }
};

const now = Date.now() - 10000;

sqlite.exec(`
  INSERT INTO users (id) VALUES ('user-1'), ('user-2');
`);

function addWatch(id, user, productId, retailer, active = 1) {
  sqlite.prepare(`
    INSERT INTO price_watches (
      id, user_id, product_id, retailer,
      title, product_url, initial_price,
      target_price, currency, active,
      notifications_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, user, productId, retailer,
    "Test product", "https://example.com/product",
    1000, 800, "INR", active, 0, now, now
  );
}

function product(overrides = {}) {
  return {
    id: "product-1",
    store: "Test Retailer",
    title: "Test product",
    price: 750,
    currency: "INR",
    ...overrides
  };
}

function count() {
  return sqlite.prepare(
    "SELECT COUNT(*) AS total FROM price_observations"
  ).get().total;
}

let passed = 0;

async function test(name, operation) {
  await operation();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

try {
  addWatch("watch-1", "user-1", "product-1", "Test Retailer");

  await test("Active watch records price", async () => {
    const result = await recordPriceObservations(db, [product()], now);
    assert.equal(result.recorded, 1);
    assert.equal(count(), 1);
  });

  await test("Untracked product skipped", async () => {
    const result = await recordPriceObservations(
      db, [product({ id: "untracked" })], now
    );
    assert.equal(result.recorded, 0);
  });

  addWatch("watch-2", "user-1", "paused-product", "Test Retailer", 0);

  await test("Paused watch skipped", async () => {
    const result = await recordPriceObservations(
      db, [product({ id: "paused-product" })], now
    );
    assert.equal(result.recorded, 0);
  });

  await test("Duplicate observation rejected", async () => {
    const result = await recordPriceObservations(db, [product()], now);
    assert.equal(result.recorded, 0);
    assert.equal(count(), 1);
  });

  addWatch("watch-3", "user-2", "product-1", "Test Retailer");

  await test("Multiple users share one observation", async () => {
    const result = await recordPriceObservations(
      db, [product()], now + 1
    );
    assert.equal(result.recorded, 1);
    assert.equal(count(), 2);
  });

  await test("Invalid prices rejected", async () => {
    for (const price of [-100, 0, null, NaN, Infinity, "750", 100000001]) {
      const result = await recordPriceObservations(
        db, [product({ price })], now + 2
      );
      assert.equal(result.recorded, 0);
    }
  });

  await test("Invalid currency rejected", async () => {
    const result = await recordPriceObservations(
      db, [product({ currency: "USD" })], now + 2
    );
    assert.equal(result.recorded, 0);
  });

  await test("Invalid timestamps rejected", async () => {
    for (const timestamp of [0, -1, NaN, 1.5, Date.now() + 60000]) {
      await assert.rejects(
        recordPriceObservations(db, [product()], timestamp)
      );
    }
  });

  addWatch("watch-4", "user-1", "product-1", "Other Retailer");

  await test("Different retailers remain separate", async () => {
    const result = await recordPriceObservations(
      db, [product({ store: "Other Retailer" })], now
    );
    assert.equal(result.recorded, 1);
    assert.equal(count(), 3);
  });

  await test("Repeated products deduplicated", async () => {
    const result = await recordPriceObservations(
      db, [product(), product(), product()], now + 3
    );
    assert.equal(result.recorded, 1);
    assert.equal(count(), 4);
  });

  await test("New timestamp records new price", async () => {
    const result = await recordPriceObservations(
      db, [product({ price: 650 })], now + 4
    );
    assert.equal(result.recorded, 1);
    assert.equal(count(), 5);
  });

  await test("Serper observations retain their source", async () => {
    addWatch("watch-5", "user-1", "serpapi-123", "Test Retailer");
    await recordPriceObservations(db, [product({ id: "serpapi-123" })], now, "serper");
    assert.equal(sqlite.prepare(
      "SELECT source FROM price_observations WHERE product_id = 'serpapi-123'"
    ).get().source, "serper");
  });

  await test("100 results use one observation statement", async () => {
    let statements=0;
    const tracked={prepare(query){statements++;return db.prepare(query)}};
    const result=await recordPriceObservations(tracked,Array.from({length:100},(_,i)=>product({id:"unknown-"+i})),now);
    assert.equal(statements,1);
    assert.equal(result.eligible,100);
    assert.equal(result.recorded,0);
  });
  console.log(`\nALL ${passed} OBSERVATION TESTS PASSED`);
  console.table(
    sqlite.prepare(`
      SELECT product_id, retailer, price, currency, source
      FROM price_observations
      ORDER BY observed_at
    `).all()
  );

} finally {
  sqlite.close();
}
