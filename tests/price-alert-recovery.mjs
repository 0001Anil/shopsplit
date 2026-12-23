import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recoverPriceAlerts } from "../lib/price-tracking/recovery.ts";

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
          async run() {
            const result = sqlite.prepare(sql).run(...params);
            return {
              success: true,
              meta: { changes: Number(result.changes) }
            };
          },
          async all() {
            return {
              success: true,
              results: sqlite.prepare(sql).all(...params)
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
  enabled = 1,
  updated = now - 3600000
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
    updated, updated
  );
}

function observation({
  id = "obs-1",
  price = 650,
  time = now - 2000,
  source = "serpapi"
} = {}) {
  sqlite.prepare(`
    INSERT INTO price_observations (
      id, product_id, retailer, price,
      currency, source, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, "product-1", "Test Retailer",
    price, "INR", source, time
  );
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
  await test("Missed alert recovered", async () => {
    watch();
    observation();

    const result = await recoverPriceAlerts(db);

    assert.equal(result.scanned, 1);
    assert.equal(result.recovered, 1);
    assert.equal(result.failed, 0);
    assert.equal(countAlerts(), 1);
  });

  await test("Repeated recovery remains idempotent", async () => {
    watch();
    observation();

    await recoverPriceAlerts(db);
    const result = await recoverPriceAlerts(db);

    assert.equal(result.recovered, 0);
    assert.equal(countAlerts(), 1);
  });

  await test("Latest price above target prevents stale alert", async () => {
    watch();
    observation({ price: 650 });

    observation({
      id: "obs-2",
      price: 850,
      time: now - 1000
    });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Latest eligible observation selected", async () => {
    watch();
    observation({ price: 650 });

    observation({
      id: "obs-2",
      price: 600,
      time: now - 1000
    });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 1
    );

    const alert = sqlite.prepare(
      "SELECT observation_id, observed_price FROM price_alerts"
    ).get();

    assert.equal(alert.observation_id, "obs-2");
    assert.equal(alert.observed_price, 600);
  });

  await test("Paused watch excluded", async () => {
    watch({ active: 0 });
    observation();

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Disabled notifications excluded", async () => {
    watch({ enabled: 0 });
    observation();

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Expired observation excluded", async () => {
    watch({ updated: now - 172800000 });
    observation({ time: now - 90000000 });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Future observation excluded", async () => {
    watch();
    observation({ time: now + 60000 });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Observation before watch update excluded", async () => {
    watch({ updated: now - 500 });
    observation();

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Synthetic observation excluded", async () => {
    watch();
    observation({ source: "test" });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Multiple eligible users recovered independently", async () => {
    watch();
    watch({ id: "watch-2", user: "user-2" });
    observation();

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 2
    );

    assert.equal(countAlerts(), 2);
  });

  await test("Recent sent alert respects cooldown", async () => {
    watch();
    observation();
    await recoverPriceAlerts(db);

    sqlite.prepare(`
      UPDATE price_alerts
      SET status='sent', sent_at=?
    `).run(now - 60000);

    observation({
      id: "obs-2",
      price: 600,
      time: now - 1000
    });

    assert.equal(
      (await recoverPriceAlerts(db)).recovered, 0
    );
  });

  await test("Failed recovery can be retried", async () => {
    watch();
    observation();

    sqlite.exec(`
      CREATE TRIGGER simulate_recovery_failure
      BEFORE INSERT ON price_alerts
      BEGIN
        SELECT RAISE(ABORT, 'Simulated failure');
      END;
    `);

    const failed = await recoverPriceAlerts(db);

    assert.equal(failed.failed, 1);
    assert.equal(failed.recovered, 0);
    assert.equal(countAlerts(), 0);

    sqlite.exec("DROP TRIGGER simulate_recovery_failure");

    const recovered = await recoverPriceAlerts(db);

    assert.equal(recovered.recovered, 1);
    assert.equal(recovered.failed, 0);
    assert.equal(countAlerts(), 1);
  });

  await test("Empty database returns clean result", async () => {
    const result = await recoverPriceAlerts(db);

    assert.deepEqual(result, {
      scanned: 0,
      recovered: 0,
      failed: 0
    });
  });

  console.log(`\nALL ${passed}/14 RECOVERY TESTS PASSED`);

} finally {
  sqlite.close();
}