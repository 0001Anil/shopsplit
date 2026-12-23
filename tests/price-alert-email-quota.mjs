import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

import {
  reserveEmailQuota,
  clearExpiredEmailQuota
} from "../lib/price-tracking/email-quota.ts";

const sqlite = new DatabaseSync(":memory:");

sqlite.exec(readFileSync(
  "database/migrations/05003-email-quota.sql",
  "utf8"
));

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

const now = new Date().toISOString();
const dayKey = `price-alert:day:${now.slice(0, 10)}`;
const monthKey = `price-alert:month:${now.slice(0, 7)}`;

let passed = 0;

async function test(name, operation) {
  await operation();
  console.log(`PASS ${++passed}: ${name}`);
}

function counters() {
  const read = sqlite.prepare(
    "SELECT attempts FROM email_delivery_quota WHERE period_key = ?"
  );

  return [
    read.get(dayKey)?.attempts ?? 0,
    read.get(monthKey)?.attempts ?? 0
  ];
}

function seed(day, month) {
  sqlite.exec("DELETE FROM email_delivery_quota");

  const insert = sqlite.prepare(`
    INSERT INTO email_delivery_quota
    (period_key, attempts, expires_at)
    VALUES (?, ?, ?)
  `);

  insert.run(dayKey, day, Date.now() + 86400000);
  insert.run(monthKey, month, Date.now() + 86400000);
}

await test("First reservation creates both counters", async () => {
  assert.equal(await reserveEmailQuota(db), true);
  assert.deepEqual(counters(), [1, 1]);
});

await test("Both counters increment together", async () => {
  assert.equal(await reserveEmailQuota(db), true);
  assert.deepEqual(counters(), [2, 2]);
});

await test("Daily boundary reservation succeeds", async () => {
  seed(19, 100);
  assert.equal(await reserveEmailQuota(db), true);
  assert.deepEqual(counters(), [20, 101]);
});

await test("Daily limit blocks both counters", async () => {
  assert.equal(await reserveEmailQuota(db), false);
  assert.deepEqual(counters(), [20, 101]);
});

await test("Monthly boundary reservation succeeds", async () => {
  seed(5, 499);
  assert.equal(await reserveEmailQuota(db), true);
  assert.deepEqual(counters(), [6, 500]);
});

await test("Monthly limit blocks both counters", async () => {
  assert.equal(await reserveEmailQuota(db), false);
  assert.deepEqual(counters(), [6, 500]);
});

await test("Both quota limits reached", async () => {
  seed(20, 500);
  assert.equal(await reserveEmailQuota(db), false);
  assert.deepEqual(counters(), [20, 500]);
});

await test("50 reservation calls respect daily limit", async () => {
  seed(0, 0);

  const results = await Promise.all(
    Array.from({ length: 50 }, () => reserveEmailQuota(db))
  );

  assert.equal(results.filter(Boolean).length, 20);
  assert.deepEqual(counters(), [20, 20]);
});

await test("Monthly limit takes precedence", async () => {
  seed(0, 497);

  const results = await Promise.all(
    Array.from({ length: 10 }, () => reserveEmailQuota(db))
  );

  assert.equal(results.filter(Boolean).length, 3);
  assert.deepEqual(counters(), [3, 500]);
});

await test("Expired quota cleanup preserves active counters", async () => {
  sqlite.prepare(`
    INSERT INTO email_delivery_quota
    (period_key, attempts, expires_at)
    VALUES (?, ?, ?)
  `).run("expired-test", 10, Date.now() - 1000);

  assert.equal(await clearExpiredEmailQuota(db), 1);
  assert.deepEqual(counters(), [3, 500]);
});

sqlite.close();

console.log(`\nALL ${passed}/10 EMAIL QUOTA TESTS PASSED`);