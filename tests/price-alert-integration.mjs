import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordPriceObservations } from "../lib/price-tracking/observations.ts";

const sqlite = new DatabaseSync(":memory:");

sqlite.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE users (id TEXT PRIMARY KEY);
`);

sqlite.exec(readFileSync(
  "database/migrations/05001-price-tracking.sql",
  "utf8"
));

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

const now = Date.now();
let passed = 0;

function reset() {
  sqlite.exec(`
    DELETE FROM price_alerts;
    DELETE FROM price_observations;
    DELETE FROM price_watches;
    DELETE FROM users;
    INSERT INTO users VALUES ('user-1'), ('user-2');
  `);
}

function watch({
  id = "watch-1",
  user = "user-1",
  target = 700,
  active = 1,
  enabled = 1
} = {}) {
  sqlite.prepare(`
    INSERT INTO price_watches (
      id, user_id, product_id, retailer, title,
      product_url, initial_price, target_price,
      currency, active, notifications_enabled,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, user, "product-1", "Test Retailer",
    "Test Product", "https://example.com/product",
    1000, target, "INR", active, enabled,
    now - 3600000, now - 3600000
  );
}

function product(price = 650, overrides = {}) {
  return {
    id: "product-1",
    store: "Test Retailer",
    title: "Test Product",
    price,
    currency: "INR",
    url: "https://example.com/product",
    ...overrides
  };
}

function countAlerts() {
  return sqlite.prepare(
    "SELECT COUNT(*) AS total FROM price_alerts"
  ).get().total;
}

async function test(name, operation) {
  reset();
  await operation();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

try {
  await test("Observation automatically generates alert", async () => {
    watch();

    const result = await recordPriceObservations(
      db, [product()], now
    );

    assert.equal(result.recorded, 1);
    assert.equal(countAlerts(), 1);

    const alert = sqlite.prepare(`
      SELECT a.*, o.price AS actual_price
      FROM price_alerts a
      JOIN price_observations o
        ON o.id = a.observation_id
    `).get();

    assert.equal(alert.observed_price, 650);
    assert.equal(alert.actual_price, 650);
    assert.equal(alert.target_price, 700);
    assert.equal(alert.status, "pending");
  });

  await test("Price above target records without alert", async () => {
    watch();
    const result = await recordPriceObservations(
      db, [product(800)], now
    );
    assert.equal(result.recorded, 1);
    assert.equal(countAlerts(), 0);
  });

  await test("Exact target price generates alert", async () => {
    watch();
    await recordPriceObservations(db, [product(700)], now);
    assert.equal(countAlerts(), 1);
  });

  await test("Disabled notifications preserve history", async () => {
    watch({ enabled: 0 });
    const result = await recordPriceObservations(
      db, [product()], now
    );
    assert.equal(result.recorded, 1);
    assert.equal(countAlerts(), 0);
  });

  await test("Paused watch produces no observation or alert", async () => {
    watch({ active: 0 });
    const result = await recordPriceObservations(
      db, [product()], now
    );
    assert.equal(result.recorded, 0);
    assert.equal(countAlerts(), 0);
  });

  await test("Duplicate observation cannot duplicate alert", async () => {
    watch();
    await recordPriceObservations(db, [product()], now);
    const result = await recordPriceObservations(
      db, [product()], now
    );
    assert.equal(result.recorded, 0);
    assert.equal(countAlerts(), 1);
  });

  await test("Two users share observation but receive separate alerts", async () => {
    watch();
    watch({ id: "watch-2", user: "user-2" });

    const result = await recordPriceObservations(
      db, [product()], now
    );

    assert.equal(result.recorded, 1);
    assert.equal(countAlerts(), 2);
  });

  await test("Different user targets respected", async () => {
    watch();
    watch({
      id: "watch-2",
      user: "user-2",
      target: 600
    });

    await recordPriceObservations(db, [product()], now);
    assert.equal(countAlerts(), 1);

    const alert = sqlite.prepare(
      "SELECT watch_id FROM price_alerts"
    ).get();

    assert.equal(alert.watch_id, "watch-1");
  });

  await test("Untracked product creates no alert", async () => {
    watch();
    const result = await recordPriceObservations(
      db, [product(650, { id: "unknown-product" })], now
    );
    assert.equal(result.recorded, 0);
    assert.equal(countAlerts(), 0);
  });

  await test("Invalid price creates no alert", async () => {
    watch();
    const result = await recordPriceObservations(
      db, [product(-100)], now
    );
    assert.equal(result.recorded, 0);
    assert.equal(countAlerts(), 0);
  });

  await test("Alert failure does not discard observation", async () => {
    watch();

    sqlite.exec(`
      CREATE TRIGGER simulate_alert_failure
      BEFORE INSERT ON price_alerts
      BEGIN
        SELECT RAISE(ABORT, 'Simulated alert failure');
      END;
    `);

    try {
      const result = await recordPriceObservations(
        db, [product()], now
      );

      assert.equal(result.recorded, 1);
      assert.equal(countAlerts(), 0);

      const stored = sqlite.prepare(
        "SELECT COUNT(*) AS total FROM price_observations"
      ).get().total;

      assert.equal(stored, 1);
    } finally {
      sqlite.exec("DROP TRIGGER simulate_alert_failure");
    }
  });

  console.log(`\nALL ${passed}/11 INTEGRATION TESTS PASSED`);

} finally {
  sqlite.close();
}
