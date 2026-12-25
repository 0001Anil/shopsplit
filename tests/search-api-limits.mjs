import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import "./register-typescript.mjs";

const { executeProtectedApiRequest } = await import("../lib/products/api-protection.ts");
const { checkRateLimit, SEARCH_LIMITS } = await import("../lib/products/search-rate-limit.ts");
const { GLOBAL_API_LOCK_KEY } = await import("../lib/products/global-api-lock.ts");
const { evaluateQuota } = await import("../lib/products/quota.ts");

function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL("../database/migrations/04518-shopping-infrastructure.sql", import.meta.url), "utf8"));
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              return sqlite.prepare(sql).get(...values) ?? null;
            },
            async run() {
              const result = sqlite.prepare(sql).run(...values);
              return { success: true, meta: { changes: Number(result.changes) } };
            }
          };
        }
      };
    }
  };
  let calls = 0;
  const request = (client, remaining = 100, available = true) =>
    executeProtectedApiRequest(db, "test-key", client, async () => ++calls,
      async () => ({ available, remaining, ...evaluateQuota(remaining) }));
  const seed = (key, count, expiresAt) => sqlite.prepare(
    "INSERT INTO search_rate_limits VALUES (?, ?, ?, ?)"
  ).run(key, count, Date.now(), expiresAt);
  return { sqlite, db, request, seed, calls: () => calls };
}

test("Ten fresh requests succeed and the eleventh is rate limited", async t => {
  const f = fixture(t);
  for (let i = 0; i < 10; i++) assert.equal((await f.request("a")).success, true);
  const denied = await f.request("a");
  assert.equal(denied.reason, "client_rate_limited");
  assert.ok(denied.retryAfter > 0 && denied.retryAfter <= 3600);
  assert.equal(f.calls(), 10);
});

test("Multiple clients can collectively exceed the former daily limit", async t => {
  const f = fixture(t);
  for (const client of ["a", "b", "c"]) {
    for (let i = 0; i < 10; i++) assert.equal((await f.request(client)).success, true);
  }
  assert.equal(f.calls(), 30);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS count FROM search_rate_limits WHERE rate_key LIKE 'fresh:global:%'").get().count, 0);
});

test("A legacy global daily counter no longer blocks requests or gets incremented", async t => {
  const f = fixture(t);
  f.seed("fresh:global:serpapi", 10, Date.now() + 86400000);
  assert.equal((await f.request("a")).success, true);
  assert.equal(f.sqlite.prepare("SELECT request_count FROM search_rate_limits WHERE rate_key = ?").get("fresh:global:serpapi").request_count, 10);
});

test("Restricted quota retains two hourly requests per client but no global daily cap", async t => {
  const f = fixture(t);
  for (const client of ["a", "b", "c"]) {
    assert.equal((await f.request(client, 20)).success, true);
    assert.equal((await f.request(client, 20)).success, true);
    assert.equal((await f.request(client, 20)).reason, "client_rate_limited");
  }
  assert.equal(f.calls(), 6);
});

test("Exhausted or unknown provider quota blocks requests without charging hourly allowance", async t => {
  const f = fixture(t);
  assert.equal((await f.request("a", 5)).reason, "quota_exhausted");
  assert.equal((await f.request("a", 100, false)).reason, "quota_unknown");
  assert.equal(f.calls(), 0);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS count FROM search_rate_limits").get().count, 0);
});

test("Existing hourly windows reset at expiry", async t => {
  const f = fixture(t);
  f.seed("fresh:client:a", 10, Date.now() - 1);
  assert.equal((await f.request("a")).success, true);
  assert.equal(f.sqlite.prepare("SELECT request_count FROM search_rate_limits WHERE rate_key = ?").get("fresh:client:a").request_count, 1);
});

test("Existing five-count window admits five more fresh requests", async t => {
  const f = fixture(t);
  f.seed("fresh:client:a", 5, Date.now() + 3600000);
  for (let i = 0; i < 5; i++) assert.equal((await f.request("a")).success, true);
  assert.equal((await f.request("a")).reason, "client_rate_limited");
});

test("Shared per-minute anti-spam limiter remains at ten", async t => {
  const f = fixture(t);
  assert.equal(SEARCH_LIMITS.requestsPerMinute, 10);
  for (let i = 0; i < 10; i++) assert.equal((await checkRateLimit(f.db, "search:client:a", SEARCH_LIMITS.requestsPerMinute, SEARCH_LIMITS.minuteMs)).allowed, true);
  assert.equal((await checkRateLimit(f.db, "search:client:a", SEARCH_LIMITS.requestsPerMinute, SEARCH_LIMITS.minuteMs)).allowed, false);
});

test("Global concurrency lock is still enforced", async t => {
  const f = fixture(t);
  f.sqlite.prepare("INSERT INTO search_locks VALUES (?, ?, ?, ?)").run(GLOBAL_API_LOCK_KEY, "other", Date.now(), Date.now() + 60000);
  assert.equal((await f.request("a")).reason, "api_busy");
  assert.equal(f.calls(), 0);
});
