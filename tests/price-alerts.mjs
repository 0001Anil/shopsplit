import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePriceAlerts } from "../lib/price-tracking/alerts.ts";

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
  enabled = 1,
  retailer = "Test Retailer",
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
    id, user, "product-1", retailer, "Test Product",
    "https://example.com/product", 1000, target,
    "INR", active, enabled, updated, updated
  );
}

function observation({
  id = "obs-1",
  price = 650,
  source = "serpapi",
  retailer = "Test Retailer",
  time = now - 1000
} = {}) {
  sqlite.prepare(`
    INSERT INTO price_observations (
      id, product_id, retailer, price,
      currency, source, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, "product-1", retailer, price,
    "INR", source, time
  );
}

async function test(name, operation) {
  reset();
  await operation();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

try {
  await test("Price below target generates alert", async () => {
    watch();
    observation();
    assert.equal(await generatePriceAlerts(db, "obs-1"), 1);

    const alert = sqlite.prepare(
      "SELECT * FROM price_alerts"
    ).get();

    assert.equal(alert.status, "pending");
    assert.equal(alert.observed_price, 650);
    assert.equal(alert.target_price, 700);
    assert.equal(alert.attempts, 0);
  });

  await test("Price equal to target generates alert", async () => {
    watch();
    observation({ price: 700 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 1);
  });

  await test("Price above target skipped", async () => {
    watch();
    observation({ price: 800 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Paused watch skipped", async () => {
    watch({ active: 0 });
    observation();
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Notifications disabled", async () => {
    watch({ enabled: 0 });
    observation();
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Duplicate observation blocked", async () => {
    watch();
    observation();
    assert.equal(await generatePriceAlerts(db, "obs-1"), 1);
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Existing pending alert blocks new alert", async () => {
    watch();
    observation();
    await generatePriceAlerts(db, "obs-1");

    observation({ id: "obs-2", time: now - 500 });
    assert.equal(await generatePriceAlerts(db, "obs-2"), 0);
  });

  await test("Existing processing alert blocks new alert", async () => {
    watch();
    observation();
    await generatePriceAlerts(db, "obs-1");

    sqlite.exec("UPDATE price_alerts SET status='processing'");

    observation({ id: "obs-2", time: now - 500 });
    assert.equal(await generatePriceAlerts(db, "obs-2"), 0);
  });

  await test("Recent sent alert enforces cooldown", async () => {
    watch();
    observation();
    await generatePriceAlerts(db, "obs-1");

    sqlite.prepare(`
      UPDATE price_alerts
      SET status='sent', sent_at=?
    `).run(now - 60000);

    observation({ id: "obs-2", time: now - 500 });
    assert.equal(await generatePriceAlerts(db, "obs-2"), 0);
  });

  await test("Expired cooldown permits new alert", async () => {
    watch({ updated: now - 172800000 });

    observation({ time: now - 2000 });
    await generatePriceAlerts(db, "obs-1");

    sqlite.prepare(`
      UPDATE price_alerts
      SET status='sent', sent_at=?, created_at=?
    `).run(now - 90000000, now - 90000000);

    observation({ id: "obs-2", time: now - 500 });
    assert.equal(await generatePriceAlerts(db, "obs-2"), 1);
  });

  await test("Stale observation rejected", async () => {
    watch({ updated: now - 172800000 });
    observation({ time: now - 90000000 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Future observation rejected", async () => {
    watch();
    observation({ time: now + 60000 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Observation before watch update rejected", async () => {
    watch({ updated: now - 500 });
    observation({ time: now - 1000 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Synthetic source excluded", async () => {
    watch();
    observation({ source: "test" });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Different retailer excluded", async () => {
    watch();
    observation({ retailer: "Other Retailer" });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 0);
  });

  await test("Multiple eligible users receive separate alerts", async () => {
    watch();
    watch({ id: "watch-2", user: "user-2" });
    observation();
    assert.equal(await generatePriceAlerts(db, "obs-1"), 2);
  });

  await test("Different user targets respected", async () => {
    watch({ target: 700 });
    watch({ id: "watch-2", user: "user-2", target: 600 });
    observation({ price: 650 });
    assert.equal(await generatePriceAlerts(db, "obs-1"), 1);
  });

  await test("Unknown observation returns zero", async () => {
    watch();
    assert.equal(await generatePriceAlerts(db, "missing"), 0);
  });

  await test("Invalid observation ID rejected", async () => {
    await assert.rejects(generatePriceAlerts(db, ""));
    await assert.rejects(generatePriceAlerts(db, "   "));
    await assert.rejects(generatePriceAlerts(db, "x".repeat(101)));
  });

  console.log(`\nALL ${passed}/19 ALERT ENGINE TESTS PASSED`);

} finally {
  sqlite.close();
}