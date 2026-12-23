import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

import {
  processPriceAlertDeliveries
} from "../lib/price-tracking/delivery-orchestrator.ts";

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
  "05002-price-alert-delivery.sql",
  "05003-email-quota.sql"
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
          execute() {
            const result = sqlite.prepare(sql).run(...values);

            return {
              success: true,
              meta: { changes: Number(result.changes) }
            };
          },

          async run() {
            return this.execute();
          },

          async first() {
            return sqlite.prepare(sql).get(...values) ?? null;
          }
        };
      }
    };
  },

  async batch(statements) {
    sqlite.exec("BEGIN IMMEDIATE");

    try {
      const results = statements.map(s => s.execute());
      sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  }
};

let passed = 0;
let requests = [];

function setup() {
  requests = [];

  sqlite.exec(`
    DELETE FROM price_alerts;
    DELETE FROM price_observations;
    DELETE FROM price_watches;
    DELETE FROM users;
    DELETE FROM email_delivery_quota;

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
      status, attempts, created_at
    )
    VALUES (
      'alert-1', 'watch-1', 'observation-1',
      750, 800, 'pending', 0, ?
    )
  `).run(now);
}

function readAlert() {
  return sqlite.prepare(`
    SELECT * FROM price_alerts
    WHERE id = 'alert-1'
  `).get();
}

function quotaUsed() {
  return sqlite.prepare(`
    SELECT COALESCE(SUM(attempts), 0) AS total
    FROM email_delivery_quota
    WHERE period_key LIKE 'price-alert:day:%'
  `).get().total;
}

function mockFetch(status = 200) {
  return async (url, init) => {
    requests.push({
      url: String(url),
      headers: Object.fromEntries(
        new Headers(init.headers)
      ),
      body: JSON.parse(init.body)
    });

    return new Response(
      JSON.stringify(
        status === 200
          ? { id: "mock-message-001" }
          : { message: "Simulated failure" }
      ),
      {
        status,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  };
}

function options(overrides = {}) {
  return {
    enabled: true,
    apiKey: "mock-api-key",
    sender: "ShopSplit <alerts@example.com>",
    verifyRecipient: async () => "verified",
    fetcher: mockFetch(),
    ...overrides
  };
}

async function test(name, operation) {
  setup();
  await operation();
  console.log(`PASS ${++passed}: ${name}`);
}

await test("Disabled engine sends nothing", async () => {
  await processPriceAlertDeliveries(
    db, options({ enabled: false })
  );

  assert.equal(requests.length, 0);
  assert.equal(readAlert().status, "pending");
  assert.equal(quotaUsed(), 0);
});

await test("Missing API key prevents delivery", async () => {
  await processPriceAlertDeliveries(
    db, options({ apiKey: "" })
  );

  assert.equal(requests.length, 0);
  assert.equal(readAlert().attempts, 0);
});

await test("Missing sender prevents delivery", async () => {
  await processPriceAlertDeliveries(
    db, options({ sender: "" })
  );

  assert.equal(requests.length, 0);
  assert.equal(readAlert().attempts, 0);
});

await test("Missing verifier prevents delivery", async () => {
  await processPriceAlertDeliveries(
    db, options({ verifyRecipient: undefined })
  );

  assert.equal(requests.length, 0);
});

await test("Valid alert completes full delivery pipeline", async () => {
  const result = await processPriceAlertDeliveries(
    db, options()
  );

  assert.equal(result.accepted, 1);
  assert.equal(result.errors, 0);
  assert.equal(requests.length, 1);
  assert.equal(readAlert().status, "sent");
  assert.equal(readAlert().attempts, 1);
  assert.equal(readAlert().delivery_payload, null);
  assert.equal(quotaUsed(), 1);
});

await test("Correct recipient and idempotency key", async () => {
  await processPriceAlertDeliveries(db, options());

  assert.equal(
    requests[0].url,
    "https://api.resend.com/emails"
  );

  assert.deepEqual(
    requests[0].body.to,
    ["customer@example.com"]
  );

  assert.equal(
    requests[0].headers["idempotency-key"],
    "shopsplit-price-alert-alert-1"
  );
});

await test("Repeated execution does not resend accepted alert", async () => {
  await processPriceAlertDeliveries(db, options());
  await processPriceAlertDeliveries(db, options());

  assert.equal(requests.length, 1);
  assert.equal(quotaUsed(), 1);
});

await test("Rejected recipient cancels alert", async () => {
  const result = await processPriceAlertDeliveries(
    db,
    options({
      verifyRecipient: async () => "rejected"
    })
  );

  assert.equal(result.cancelled, 1);
  assert.equal(readAlert().status, "cancelled");
  assert.equal(requests.length, 0);
  assert.equal(quotaUsed(), 0);
});

await test("Unavailable verifier safely defers alert", async () => {
  const now = Date.now();

  const result = await processPriceAlertDeliveries(
    db,
    options({
      verifyRecipient: async () => "unavailable"
    })
  );

  assert.equal(result.verificationUnavailable, true);
  assert.equal(readAlert().status, "pending");
  assert.equal(readAlert().attempts, 0);
  assert.equal(readAlert().processing_token, null);
  assert.ok(readAlert().next_attempt_at >= now + 300000);
  assert.equal(requests.length, 0);
  assert.equal(quotaUsed(), 0);
});

await test("Notification opt-out prevents delivery", async () => {
  sqlite.exec(`
    UPDATE price_watches
    SET notifications_enabled = 0
  `);

  await processPriceAlertDeliveries(db, options());

  assert.equal(readAlert().status, "cancelled");
  assert.equal(requests.length, 0);
  assert.equal(quotaUsed(), 0);
});

await test("Late opt-out blocks authorised submission", async () => {
  await processPriceAlertDeliveries(
    db,
    options({
      verifyRecipient: async () => {
        sqlite.exec(`
          UPDATE price_watches
          SET notifications_enabled = 0
        `);

        return "verified";
      }
    })
  );

  assert.equal(requests.length, 0);
  assert.equal(readAlert().attempts, 0);
  assert.equal(readAlert().status, "cancelled");
});

await test("Exhausted quota safely defers alert", async () => {
  const day = new Date().toISOString().slice(0, 10);

  sqlite.prepare(`
    INSERT INTO email_delivery_quota
    VALUES (?, 20, ?)
  `).run(
    `price-alert:day:${day}`,
    Date.now() + 86400000
  );

  const now = Date.now();

  const result = await processPriceAlertDeliveries(
    db, options()
  );

  assert.equal(result.quotaBlocked, true);
  assert.equal(readAlert().status, "pending");
  assert.equal(readAlert().attempts, 0);
  assert.equal(readAlert().processing_token, null);
  assert.ok(readAlert().next_attempt_at >= now + 3600000);
  assert.equal(requests.length, 0);
  assert.equal(quotaUsed(), 20);
});

await test("Temporary provider failure schedules retry", async () => {
  const result = await processPriceAlertDeliveries(
    db, options({ fetcher: mockFetch(503) })
  );

  assert.equal(result.unsuccessful, 1);
  assert.equal(readAlert().status, "pending");
  assert.equal(readAlert().attempts, 1);
  assert.ok(readAlert().delivery_payload);
  assert.equal(quotaUsed(), 1);
});

await test("Permanent provider failure clears payload", async () => {
  await processPriceAlertDeliveries(
    db, options({ fetcher: mockFetch(401) })
  );

  assert.equal(readAlert().status, "failed");
  assert.equal(readAlert().delivery_payload, null);
  assert.equal(requests.length, 1);
});

await test("Provider rate limit schedules retry", async () => {
  await processPriceAlertDeliveries(
    db, options({ fetcher: mockFetch(429) })
  );

  assert.equal(readAlert().status, "pending");
  assert.equal(readAlert().attempts, 1);
  assert.ok(readAlert().next_attempt_at > Date.now());
});

await test("Retry preserves exact payload and idempotency key", async () => {
  await processPriceAlertDeliveries(
    db, options({ fetcher: mockFetch(503) })
  );

  sqlite.exec(`
    UPDATE price_alerts
    SET next_attempt_at = 0
  `);

  await processPriceAlertDeliveries(db, options());

  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0].body, requests[1].body);

  assert.equal(
    requests[0].headers["idempotency-key"],
    requests[1].headers["idempotency-key"]
  );

  assert.equal(readAlert().status, "sent");
  assert.equal(readAlert().attempts, 2);
  assert.equal(quotaUsed(), 2);
});

await test("Changed sender prevents inconsistent retry", async () => {
  await processPriceAlertDeliveries(
    db, options({ fetcher: mockFetch(503) })
  );

  sqlite.exec(`
    UPDATE price_alerts
    SET next_attempt_at = 0
  `);

  await processPriceAlertDeliveries(
    db,
    options({
      sender: "ShopSplit <changed@example.com>"
    })
  );

  assert.equal(requests.length, 1);
  assert.equal(readAlert().status, "failed");
  assert.equal(readAlert().delivery_payload, null);
});

await test("Overlapping orchestrator calls submit once", async () => {
  await Promise.all(
    Array.from(
      { length: 10 },
      () => processPriceAlertDeliveries(db, options())
    )
  );

  assert.equal(requests.length, 1);
  assert.equal(readAlert().status, "sent");
  assert.equal(quotaUsed(), 1);
});

sqlite.close();

assert.equal(passed, 18);

console.log(
  `\nALL ${passed}/18 ORCHESTRATOR TESTS PASSED`
);