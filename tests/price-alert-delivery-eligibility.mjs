import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

import {
  claimNextPriceAlert
} from "../lib/price-tracking/delivery-queue.ts";

import {
  getEligibleDelivery
} from "../lib/price-tracking/delivery-eligibility.ts";

import {
  beginDeliveryAttempt
} from "../lib/price-tracking/delivery-state.ts";

import {
  buildPriceAlertEmail
} from "../lib/price-tracking/email-content.ts";

const sqlite = new DatabaseSync(":memory:");

sqlite.exec("PRAGMA foreign_keys = ON");

sqlite.exec(`
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    email_verified INTEGER NOT NULL
  );
`);

for (const migration of [
  "05001-price-tracking.sql",
  "05002-price-alert-delivery.sql"
]) {
  sqlite.exec(readFileSync(
    `database/migrations/${migration}`,
    "utf8"
  ));
}

const db = {
  prepare(sql) {
    return {
      bind(...values) {
        return {
          async run() {
            const result = sqlite.prepare(sql).run(...values);
            return {
              success: true,
              meta: { changes: Number(result.changes) }
            };
          },

          async first() {
            return sqlite.prepare(sql).get(...values) ?? null;
          }
        };
      }
    };
  }
};

let passed = 0;

async function setup() {
  sqlite.exec(`
    DELETE FROM price_alerts;
    DELETE FROM price_observations;
    DELETE FROM price_watches;
    DELETE FROM users;

    INSERT INTO users
    VALUES ('user-1', 'customer@example.com', 1);
  `);

  const now = Date.now();

  sqlite.prepare(`
    INSERT INTO price_watches (
      id, user_id, product_id, retailer, title,
      product_url, initial_price, target_price,
      currency, active, notifications_enabled,
      created_at, updated_at
    )
    VALUES (
      'watch-1', 'user-1', 'product-1',
      'Test Retailer', 'Test Product',
      'https://example.com/product',
      1000, 800, 'INR', 1, 1, ?, ?
    )
  `).run(now - 60000, now - 60000);

  sqlite.prepare(`
    INSERT INTO price_observations (
      id, product_id, retailer, price,
      currency, source, observed_at
    )
    VALUES (
      'observation-1', 'product-1',
      'Test Retailer', 750,
      'INR', 'serpapi', ?
    )
  `).run(now - 1000);

  sqlite.prepare(`
    INSERT INTO price_alerts (
      id, watch_id, observation_id,
      observed_price, target_price,
      status, attempts, created_at
    )
    VALUES (
      'alert-1', 'watch-1', 'observation-1',
      750, 800, 'pending', 0, ?
    )
  `).run(now);

  const claim = await claimNextPriceAlert(db);
  assert.ok(claim);

  return claim;
}

async function test(name, operation) {
  const claim = await setup();
  await operation(claim);
  console.log(`PASS ${++passed}: ${name}`);
}

function readAlert() {
  return sqlite.prepare(`
    SELECT * FROM price_alerts
    WHERE id = 'alert-1'
  `).get();
}

await test("Eligible alert returns verified recipient", async claim => {
  const delivery = await getEligibleDelivery(db, claim);

  assert.ok(delivery);
  assert.equal(delivery.email, "customer@example.com");
  assert.equal(delivery.observed_price, 750);
  assert.equal(delivery.target_price, 800);
});

const rejectionCases = [
  [
    "Paused watch rejected",
    "UPDATE price_watches SET active = 0"
  ],
  [
    "Notification opt-out rejected",
    "UPDATE price_watches SET notifications_enabled = 0"
  ],
  [
    "Unverified email rejected",
    "UPDATE users SET email_verified = 0"
  ],
  [
    "Invalid email rejected",
    "UPDATE users SET email = 'invalid-email'"
  ],
  [
    "Changed target rejected",
    "UPDATE price_watches SET target_price = 700"
  ],
  [
    "Mismatched product rejected",
    "UPDATE price_observations SET product_id = 'other-product'"
  ],
  [
    "Mismatched retailer rejected",
    "UPDATE price_observations SET retailer = 'Other Retailer'"
  ],
  [
    "Mismatched currency rejected",
    "UPDATE price_observations SET currency = 'USD'"
  ],
  [
    "Synthetic observation rejected",
    "UPDATE price_observations SET source = 'test'"
  ],
  [
    "Changed observed price rejected",
    "UPDATE price_observations SET price = 900"
  ],
  [
    "Expired observation rejected",
    "UPDATE price_observations SET observed_at = 1"
  ],
  [
    "Future observation rejected",
    "UPDATE price_observations SET observed_at = 9999999999999"
  ],
  [
    "Expired processing lease rejected",
    "UPDATE price_alerts SET processing_started_at = 1"
  ],
  [
    "Exhausted attempts rejected",
    "UPDATE price_alerts SET attempts = 3"
  ],
  [
    "Invalid processing token rejected",
    "UPDATE price_alerts SET processing_token = 'other-token'"
  ],
  [
    "Cancelled alert rejected",
    "UPDATE price_alerts SET status = 'cancelled'"
  ],
  [
    "Observation before watch update rejected",
    "UPDATE price_watches SET updated_at = 9999999999999"
  ]
];

for (const [name, sql] of rejectionCases) {
  await test(name, async claim => {
    sqlite.exec(sql);

    assert.equal(
      await getEligibleDelivery(db, claim),
      null
    );
  });
}

await test("Newer observation invalidates old alert", async claim => {
  sqlite.prepare(`
    INSERT INTO price_observations
    VALUES (
      'newer-observation', 'product-1',
      'Test Retailer', 950,
      'INR', 'serpapi', ?
    )
  `).run(Date.now());

  assert.equal(
    await getEligibleDelivery(db, claim),
    null
  );
});

await test("Valid alert authorises one delivery attempt", async claim => {
  const delivery = await getEligibleDelivery(db, claim);

  const payload = buildPriceAlertEmail(
    "ShopSplit <alerts@example.com>",
    delivery
  );

  assert.equal(
    await beginDeliveryAttempt(db, claim, payload),
    true
  );

  assert.equal(readAlert().attempts, 1);
  assert.ok(readAlert().first_attempt_at);
  assert.ok(readAlert().delivery_payload);
});

await test("Same claim cannot authorise twice", async claim => {
  const delivery = await getEligibleDelivery(db, claim);

  const payload = buildPriceAlertEmail(
    "ShopSplit <alerts@example.com>",
    delivery
  );

  assert.equal(
    await beginDeliveryAttempt(db, claim, payload),
    true
  );

  assert.equal(
    await beginDeliveryAttempt(db, claim, payload),
    false
  );

  assert.equal(readAlert().attempts, 1);
});

const finalValidationCases = [
  [
    "Late notification opt-out blocks submission",
    "UPDATE price_watches SET notifications_enabled = 0"
  ],
  [
    "Late pause blocks submission",
    "UPDATE price_watches SET active = 0"
  ],
  [
    "Late email change blocks submission",
    "UPDATE users SET email = 'changed@example.com'"
  ],
  [
    "Late email unverification blocks submission",
    "UPDATE users SET email_verified = 0"
  ],
  [
    "Late target change blocks submission",
    "UPDATE price_watches SET target_price = 700"
  ],
  [
    "Late processing token change blocks submission",
    "UPDATE price_alerts SET processing_token = 'new-token'"
  ]
];

for (const [name, sql] of finalValidationCases) {
  await test(name, async claim => {
    const delivery = await getEligibleDelivery(db, claim);

    assert.ok(delivery);

    const payload = buildPriceAlertEmail(
      "ShopSplit <alerts@example.com>",
      delivery
    );

    sqlite.exec(sql);

    assert.equal(
      await beginDeliveryAttempt(db, claim, payload),
      false
    );

    assert.equal(readAlert().attempts, 0);
    assert.equal(readAlert().delivery_payload, null);
  });
}

await test("Incorrect payload recipient blocks submission", async claim => {
  const delivery = await getEligibleDelivery(db, claim);

  const payload = buildPriceAlertEmail(
    "ShopSplit <alerts@example.com>",
    delivery
  );

  payload.to = ["other@example.com"];

  assert.equal(
    await beginDeliveryAttempt(db, claim, payload),
    false
  );

  assert.equal(readAlert().attempts, 0);
});

sqlite.close();

assert.equal(passed, 28);

console.log(`\nALL ${passed}/28 DELIVERY ELIGIBILITY TESTS PASSED`);