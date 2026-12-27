import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
function load(file) {
  const mod = {};
  new Function(
    "module",
    buildSync({
      entryPoints: ["lib/deals/" + file + ".ts"],
      bundle: true,
      format: "cjs",
      write: false,
    }).outputFiles[0].text,
  )(mod);
  return mod.exports;
}
const { refreshDeals } = load("scheduled");
const { readDeals } = load("read");
const { categories } = load("catalog");
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("database/migrations/05601-daily-deals.sql", "utf8"));
sql.exec(
  "CREATE TABLE admin_actions(id INTEGER,kind TEXT,target_user_id TEXT,active INTEGER); CREATE TABLE search_cache(response_json TEXT,created_at INTEGER,expires_at INTEGER)",
);
const DB = {
  prepare(query) {
    return {
      bind(...values) {
        const stmt = sql.prepare(query);
        return {
          run: () => ({ meta: stmt.run(...values) }),
          first: () => stmt.get(...values),
          all: () => ({ results: stmt.all(...values) }),
        };
      },
      first: () => sql.prepare(query).get(),
    };
  },
  batch(queries) {
    return queries.map((q) => q.run());
  },
};
const env = { DB, DATAFORSEO_LOGIN: "a", DATAFORSEO_PASSWORD: "b" };
let posts = 0,
  gets = 0;
const fixture = {
  type: "google_shopping_serp",
  title: "5G smartphone 128GB",
  currency: "INR",
  price: 10000,
  old_price: 12500,
  seller: "Amazon.in",
  product_images: ["https://encrypted-tbn1.gstatic.com/shopping?a"],
};
const request = async (url, init) => {
  let tasks;
  if (init.method === "POST") {
    posts++;
    const payload = JSON.parse(init.body);
    assert.equal(payload.length, categories.length);
    assert.ok(payload.every((t) => t.location_code === 2356 && t.depth === 40));
    tasks = payload.map((t) => ({ status_code: 20100, data: t, id: t.tag }));
  } else {
    gets++;
    tasks =
      gets === 1
        ? [{ status_code: 40602 }]
        : [
            {
              status_code: 20000,
              result: [
                {
                  items: [
                    fixture,
                    { ...fixture, price: 8000, currency: "USD" },
                    { ...fixture, price: 1 },
                  ],
                },
              ],
            },
          ];
  }
  return Response.json({ status_code: 20000, tasks });
};
const start = Date.parse("2026-12-26T00:30Z");
await refreshDeals(env, start - 1, request);
await refreshDeals({ DB }, start, request);
assert.equal(posts, 0);
await Promise.all([
  refreshDeals(env, start, request),
  refreshDeals(env, start, request),
]);
await refreshDeals(env, start + 300000, request);
await refreshDeals(env, start + 600000, request);
await refreshDeals(env, start + 900000, request);
assert.equal(posts, 1);
assert.equal(gets, 9);
const results = await readDeals(DB, start + 900000);
const phone = results.get("phones").offers[0];
assert.equal(phone.discount, 20);
assert.match(phone.url, /tag=shopsplit-21/);
assert.equal((await readDeals(DB, start + 2 * 86400000)).size, 0);
await refreshDeals(env, start + 86400000, request);
assert.equal(posts, 2);
console.log(
  "Daily billing guard, India schedule, pending tasks, offers and expiration passed",
);
