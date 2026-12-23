import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

import {
  claimNextPriceAlert,
  recoverInterruptedDeliveries,
  expirePendingDeliveries
} from "../lib/price-tracking/delivery-queue.ts";

const sqlite = new DatabaseSync(":memory:");

sqlite.exec("PRAGMA foreign_keys = ON");

sqlite.exec(`
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 1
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

const now = Date.now();

sqlite.exec(`
  INSERT INTO users (id, email, email_verified)
  VALUES ('test-user', 'customer@example.com', 1);
`);

sqlite.prepare(`
  INSERT INTO price_watches (
    id, user_id, product_id, retailer, title,
    product_url, initial_price, target_price,
    currency, active, notifications_enabled,
    created_at, updated_at
  )
  VALUES (
    'watch-1', 'test-user', 'product-1',
    'Test Retailer', 'Test Product',
    'https://example.com/product',
    1000, 800, 'INR', 1, 1, ?, ?
  )
`).run(now - 60000, now - 60000);

let passed = 0;

async function test(name, operation) {
  sqlite.exec(`
    DELETE FROM price_alerts;
    DELETE FROM price_observations;
  `);

  await operation();
  console.log(`PASS ${++passed}: ${name}`);
}

function seed(id, options = {}) {
  const created = options.created ?? Date.now() - 1000;
  const observationId = `observation-${id}`;

  sqlite.prepare(`
    INSERT INTO price_observations (
      id, product_id, retailer, price,
      currency, source, observed_at
    )
    VALUES (
      ?, 'product-1', 'Test Retailer',
      750, 'INR', 'serpapi', ?
    )
  `).run(observationId, created);

  sqlite.prepare(`
    INSERT INTO price_alerts (
      id, watch_id, observation_id,
      observed_price, target_price,
      status, attempts, created_at,
      processing_token, processing_started_at,
      next_attempt_at, first_attempt_at,
      delivery_payload
    )
    VALUES (
      ?, 'watch-1', ?, 750, 800,
      ?, ?, ?, ?, ?, ?, ?, ?
    )
  `).run(
    id,
    observationId,
    options.status ?? "pending",
    options.attempts ?? 0,
    created,
    options.token ?? null,
    options.started ?? null,
    options.next ?? 0,
    options.first ?? null,
    options.payload ?? null
  );
}

function read(id) {
  return sqlite.prepare(`
    SELECT * FROM price_alerts WHERE id = ?
  `).get(id);
}

await test("Empty queue returns null", async () => {
  assert.equal(await claimNextPriceAlert(db), null);
});

await test("Pending alert claimed successfully", async () => {
  seed("alert-1");

  const claim = await claimNextPriceAlert(db);

  assert.equal(claim.id, "alert-1");
  assert.equal(read("alert-1").status, "processing");
  assert.ok(claim.processing_token);
  assert.equal(claim.attempts, 0);
});

await test("Same alert cannot be claimed twice", async () => {
  seed("alert-1");

  assert.ok(await claimNextPriceAlert(db));
  assert.equal(await claimNextPriceAlert(db), null);
});

await test("20 claim calls produce one successful claim", async () => {
  seed("alert-1");

  const results = await Promise.all(
    Array.from({ length: 20 }, () => claimNextPriceAlert(db))
  );

  assert.equal(results.filter(Boolean).length, 1);
});

await test("Oldest eligible alert claimed first", async () => {
  seed("older", { created: Date.now() - 5000 });
  seed("newer", { created: Date.now() - 1000 });

  const claim = await claimNextPriceAlert(db);

  assert.equal(claim.id, "older");
});

await test("Future retry is not claimed", async () => {
  seed("alert-1", { next: Date.now() + 60000 });

  assert.equal(await claimNextPriceAlert(db), null);
});

await test("Exhausted alert is not claimed", async () => {
  seed("alert-1", { attempts: 3 });

  assert.equal(await claimNextPriceAlert(db), null);
});

await test("Expired alert is not claimed", async () => {
  seed("alert-1", {
    created: Date.now() - 90000000
  });

  assert.equal(await claimNextPriceAlert(db), null);
});

await test("Expired processing lease is recovered", async () => {
  seed("alert-1", {
    status: "processing",
    token: "old-token",
    started: Date.now() - 180000
  });

  assert.equal(await recoverInterruptedDeliveries(db), 1);

  const row = read("alert-1");

  assert.equal(row.status, "pending");
  assert.equal(row.processing_token, null);
  assert.equal(row.processing_started_at, null);
});

await test("Active processing lease is preserved", async () => {
  seed("alert-1", {
    status: "processing",
    token: "active-token",
    started: Date.now()
  });

  assert.equal(await recoverInterruptedDeliveries(db), 0);
  assert.equal(read("alert-1").status, "processing");
});

await test("Recovered alert receives a new token", async () => {
  seed("alert-1", {
    status: "processing",
    token: "old-token",
    started: Date.now() - 180000
  });

  await recoverInterruptedDeliveries(db);

  const claim = await claimNextPriceAlert(db);

  assert.notEqual(claim.processing_token, "old-token");
});

await test("Recoverable retry preserves email payload", async () => {
  seed("alert-1", {
    status: "processing",
    attempts: 1,
    started: Date.now() - 180000,
    first: Date.now() - 180000,
    payload: "mock-payload"
  });

  await recoverInterruptedDeliveries(db);

  assert.equal(read("alert-1").status, "pending");
  assert.equal(read("alert-1").delivery_payload, "mock-payload");
});

await test("Exhausted processing alert clears payload", async () => {
  seed("alert-1", {
    status: "processing",
    attempts: 3,
    started: Date.now() - 180000,
    payload: "mock-payload"
  });

  await recoverInterruptedDeliveries(db);

  assert.equal(read("alert-1").status, "failed");
  assert.equal(read("alert-1").delivery_payload, null);
});

await test("Expired unattempted alert is cancelled", async () => {
  seed("alert-1", {
    created: Date.now() - 90000000
  });

  assert.equal(await expirePendingDeliveries(db), 1);
  assert.equal(read("alert-1").status, "cancelled");
});

await test("Expired attempted alert fails and clears payload", async () => {
  seed("alert-1", {
    attempts: 1,
    created: Date.now() - 90000000,
    payload: "mock-payload"
  });

  await expirePendingDeliveries(db);

  assert.equal(read("alert-1").status, "failed");
  assert.equal(read("alert-1").delivery_payload, null);
});

await test("Expired idempotency retry window blocks claim", async () => {
  seed("alert-1", {
    attempts: 1,
    first: Date.now() - 84000000
  });

  assert.equal(await claimNextPriceAlert(db), null);

  await expirePendingDeliveries(db);

  assert.equal(read("alert-1").status, "failed");
});

await test("Sent and cancelled alerts remain untouched", async () => {
  seed("sent-alert", {
    status: "sent",
    created: Date.now() - 90000000
  });

  seed("cancelled-alert", {
    status: "cancelled",
    created: Date.now() - 90001000
  });

  assert.equal(await claimNextPriceAlert(db), null);
  assert.equal(await recoverInterruptedDeliveries(db), 0);
  assert.equal(await expirePendingDeliveries(db), 0);

  assert.equal(read("sent-alert").status, "sent");
  assert.equal(read("cancelled-alert").status, "cancelled");
});

sqlite.close();

console.log(`\nALL ${passed}/17 DELIVERY QUEUE TESTS PASSED`);