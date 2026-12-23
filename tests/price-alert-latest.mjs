import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePriceAlerts } from "../lib/price-tracking/alerts.ts";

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
    INSERT INTO users VALUES ('user-1');
  `);

  sqlite.prepare(`
    INSERT INTO price_watches (
      id, user_id, product_id, retailer, title,
      product_url, initial_price, target_price,
      currency, active, notifications_enabled,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "watch-1", "user-1", "product-1",
    "Test Retailer", "Test Product",
    "https://example.com/product",
    1000, 700, "INR", 1, 1,
    now - 3600000, now - 3600000
  );
}

function observation({
  id,
  price,
  time,
  product = "product-1",
  retailer = "Test Retailer",
  source = "serpapi"
}) {
  sqlite.prepare(`
    INSERT INTO price_observations (
      id, product_id, retailer, price,
      currency, source, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, product, retailer, price,
    "INR", source, time
  );
}

async function test(name, operation) {
  reset();
  await operation();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

function older() {
  observation({
    id: "old",
    price: 650,
    time: now - 2000
  });
}

try {
  await test("Newer higher price blocks outdated alert", async () => {
    older();

    observation({
      id: "new",
      price: 850,
      time: now - 1000
    });

    assert.equal(await generatePriceAlerts(db, "old"), 0);
  });

  await test("Newer lower price supersedes older price", async () => {
    older();

    observation({
      id: "new",
      price: 600,
      time: now - 1000
    });

    assert.equal(await generatePriceAlerts(db, "old"), 0);
    assert.equal(await generatePriceAlerts(db, "new"), 1);

    const alert = sqlite.prepare(`
      SELECT observation_id, observed_price
      FROM price_alerts
    `).get();

    assert.equal(alert.observation_id, "new");
    assert.equal(alert.observed_price, 600);
  });

  await test("Latest eligible observation generates alert", async () => {
    older();
    assert.equal(await generatePriceAlerts(db, "old"), 1);
  });

  await test("Different product does not suppress alert", async () => {
    older();

    observation({
      id: "new",
      price: 850,
      time: now - 1000,
      product: "product-2"
    });

    assert.equal(await generatePriceAlerts(db, "old"), 1);
  });

  await test("Different retailer does not suppress alert", async () => {
    older();

    observation({
      id: "new",
      price: 850,
      time: now - 1000,
      retailer: "Other Retailer"
    });

    assert.equal(await generatePriceAlerts(db, "old"), 1);
  });

  await test("Synthetic observation does not suppress alert", async () => {
    older();

    observation({
      id: "new",
      price: 850,
      time: now - 1000,
      source: "test"
    });

    assert.equal(await generatePriceAlerts(db, "old"), 1);
  });

  await test("Future observation does not suppress alert", async () => {
    older();

    observation({
      id: "new",
      price: 850,
      time: now + 60000
    });

    assert.equal(await generatePriceAlerts(db, "old"), 1);
  });

  console.log(`\nALL ${passed}/7 LATEST PRICE TESTS PASSED`);

} finally {
  sqlite.close();
}