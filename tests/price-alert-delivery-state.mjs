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
  beginDeliveryAttempt,
  completeDeliveryAttempt,
  cancelClaimedDelivery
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

async function setup(attempts = 0) {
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
    INSERT INTO price_observations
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
      status, attempts, created_at,
      first_attempt_at
    )
    VALUES (
      'alert-1', 'watch-1', 'observation-1',
      750, 800, 'pending', ?, ?, ?
    )
  `).run(
    attempts,
    now,
    attempts > 0 ? now - 60000 : null
  );

  const claim = await claimNextPriceAlert(db);
  assert.ok(claim);

  return claim;
}

function read() {
  return sqlite.prepare(`
    SELECT * FROM price_alerts
    WHERE id = 'alert-1'
  `).get();
}

async function begin(claim) {
  const delivery = await getEligibleDelivery(db, claim);
  assert.ok(delivery);

  const payload = buildPriceAlertEmail(
    "ShopSplit <alerts@example.com>",
    delivery
  );

  assert.equal(
    await beginDeliveryAttempt(db, claim, payload),
    true
  );

  return payload;
}

async function test(name, operation) {
  await operation();
  console.log(`PASS ${++passed}: ${name}`);
}

const temporaryFailure = {
  success: false,
  retryable: true,
  error: "email_http_503"
};

await test("Successful submission marks alert sent", async () => {
  const claim = await setup();
  await begin(claim);

  assert.equal(await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "mock-message-001"
  }), true);

  assert.equal(read().status, "sent");
  assert.equal(read().provider_message_id, "mock-message-001");
  assert.ok(read().sent_at);
});

await test("Successful submission clears sensitive payload", async () => {
  const claim = await setup();
  await begin(claim);

  await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "mock-message"
  });

  assert.equal(read().delivery_payload, null);
  assert.equal(read().processing_token, null);
  assert.equal(read().processing_started_at, null);
  assert.equal(read().last_error, null);
});

await test("First temporary failure schedules retry", async () => {
  const claim = await setup();
  await begin(claim);

  const now = Date.now();

  await completeDeliveryAttempt(db, claim, temporaryFailure);

  assert.equal(read().status, "pending");
  assert.equal(read().attempts, 1);
  assert.ok(read().next_attempt_at >= now + 300000);
  assert.ok(read().delivery_payload);
});

await test("Second failure uses longer backoff", async () => {
  const claim = await setup(1);
  await begin(claim);

  const now = Date.now();

  await completeDeliveryAttempt(db, claim, temporaryFailure);

  assert.equal(read().status, "pending");
  assert.equal(read().attempts, 2);
  assert.ok(read().next_attempt_at >= now + 900000);
});

await test("Third failure exhausts retry allowance", async () => {
  const claim = await setup(2);
  await begin(claim);

  await completeDeliveryAttempt(db, claim, temporaryFailure);

  assert.equal(read().status, "failed");
  assert.equal(read().attempts, 3);
  assert.equal(read().delivery_payload, null);
});

await test("Permanent failure stops retrying", async () => {
  const claim = await setup();
  await begin(claim);

  await completeDeliveryAttempt(db, claim, {
    success: false,
    retryable: false,
    error: "email_http_401"
  });

  assert.equal(read().status, "failed");
  assert.equal(read().next_attempt_at, 0);
  assert.equal(read().delivery_payload, null);
});

await test("Longer provider retry delay takes precedence", async () => {
  const claim = await setup();
  await begin(claim);

  const now = Date.now();

  await completeDeliveryAttempt(db, claim, {
    ...temporaryFailure,
    retryAfterMs: 1800000
  });

  assert.ok(read().next_attempt_at >= now + 1800000);
});

await test("Retry outside allowed window is rejected", async () => {
  const claim = await setup();
  await begin(claim);

  await completeDeliveryAttempt(db, claim, {
    ...temporaryFailure,
    retryAfterMs: 90000000
  });

  assert.equal(read().status, "failed");
  assert.equal(read().delivery_payload, null);
});

await test("Sensitive provider errors are sanitised", async () => {
  const claim = await setup();
  await begin(claim);

  await completeDeliveryAttempt(db, claim, {
    success: false,
    retryable: false,
    error: "Sensitive API credential or customer data"
  });

  assert.equal(read().last_error, "email_delivery_failure");
});

await test("Stale worker cannot mark alert sent", async () => {
  const claim = await setup();
  await begin(claim);

  sqlite.exec(`
    UPDATE price_alerts
    SET processing_token = 'replacement-token'
  `);

  assert.equal(await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "mock-message"
  }), false);

  assert.equal(read().status, "processing");
  assert.equal(read().processing_token, "replacement-token");
});

await test("Stale worker cannot schedule retry", async () => {
  const claim = await setup();
  await begin(claim);

  sqlite.exec(`
    UPDATE price_alerts
    SET processing_token = 'replacement-token'
  `);

  assert.equal(
    await completeDeliveryAttempt(db, claim, temporaryFailure),
    false
  );

  assert.equal(read().status, "processing");
});

await test("Completion without authorised attempt is rejected", async () => {
  const claim = await setup();

  assert.equal(await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "mock-message"
  }), false);

  assert.equal(read().attempts, 0);
});

await test("Duplicate completion cannot overwrite result", async () => {
  const claim = await setup();
  await begin(claim);

  assert.equal(await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "original-message"
  }), true);

  assert.equal(await completeDeliveryAttempt(db, claim, {
    success: true,
    messageId: "duplicate-message"
  }), false);

  assert.equal(read().provider_message_id, "original-message");
});

await test("Unattempted alert can be cancelled", async () => {
  const claim = await setup();

  assert.equal(await cancelClaimedDelivery(db, claim), true);
  assert.equal(read().status, "cancelled");
  assert.equal(read().processing_token, null);
});

await test("Previously attempted cancellation becomes failed", async () => {
  const claim = await setup(1);

  assert.equal(await cancelClaimedDelivery(db, claim), true);
  assert.equal(read().status, "failed");
  assert.equal(read().delivery_payload, null);
});

await test("Stale worker cannot cancel another claim", async () => {
  const claim = await setup();

  sqlite.exec(`
    UPDATE price_alerts
    SET processing_token = 'replacement-token'
  `);

  assert.equal(await cancelClaimedDelivery(db, claim), false);
  assert.equal(read().status, "processing");
});

await test("Changed retry payload is rejected", async () => {
  const claim = await setup();

  const payload = await begin(claim);

  await completeDeliveryAttempt(db, claim, temporaryFailure);

  sqlite.exec(`
    UPDATE price_alerts
    SET next_attempt_at = 0
  `);

  const retryClaim = await claimNextPriceAlert(db);
  assert.ok(retryClaim);

  assert.equal(await beginDeliveryAttempt(
    db,
    retryClaim,
    { ...payload, text: "Changed retry content" }
  ), false);

  assert.equal(read().attempts, 1);
});

await test("Identical retry payload is accepted", async () => {
  const claim = await setup();

  const payload = await begin(claim);

  await completeDeliveryAttempt(db, claim, temporaryFailure);

  sqlite.exec(`
    UPDATE price_alerts
    SET next_attempt_at = 0
  `);

  const retryClaim = await claimNextPriceAlert(db);
  assert.ok(retryClaim);

  assert.equal(
    await beginDeliveryAttempt(db, retryClaim, payload),
    true
  );

  assert.equal(read().attempts, 2);
  assert.equal(read().delivery_payload, JSON.stringify(payload));
});

sqlite.close();

assert.equal(passed, 18);

console.log(`\nALL ${passed}/18 DELIVERY STATE TESTS PASSED`);