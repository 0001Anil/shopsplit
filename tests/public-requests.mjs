import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";

function load(path) {
  const mod = {};
  new Function(
    "module",
    buildSync({
      entryPoints: [path],
      bundle: true,
      write: false,
      format: "cjs",
    }).outputFiles[0].text,
  )(mod);
  return mod.exports;
}
const { publicRequest } = load("lib/public-requests.ts");
const { categories } = load("lib/deals/catalog.ts");
const { readDeals } = load("lib/deals/read.ts");
const { indiaDay } = load("lib/products/catalog.ts");
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("database/migrations/05601-daily-deals.sql", "utf8"));
sql.exec(
  "CREATE TABLE search_cache(response_json TEXT,created_at INT,expires_at INT)",
);
const now = Date.now(),
  day = indiaDay(now);
let reads = 0;
const db = {
  prepare(query) {
    return {
      bind(...args) {
        return {
          all() {
            reads++;
            return { results: sql.prepare(query).all(...args) };
          },
        };
      },
    };
  },
};
const cache = new Map();
const edge = {
  async match(key) {
    return cache.get(key.url)?.clone();
  },
  async put(key, value) {
    assert.equal(key.headers.has("cookie"), false);
    cache.set(key.url, value);
  },
};
const ctx = {
  waitUntil(p) {
    return p;
  },
};
function call(path, headers = {}, method = "GET") {
  return publicRequest(
    new Request("https://shopsplit.in" + path, { headers, method }),
    db,
    ctx,
    edge,
  );
}
for (const path of [
  "/api/me",
  "/wallet",
  "/profile",
  "/api/search",
  "/api/home-deals?x=1",
]) {
  assert.equal(call(path, { cookie: "session=test" }), undefined);
  assert.equal(call(path, { authorization: "Bearer test" }), undefined);
  assert.equal(call(path, {}, "POST"), undefined);
}
const user = call("/api/me");
assert.equal(user.headers.get("cache-control"), "private, no-store");
assert.deepEqual(await user.json(), {
  success: true,
  user: null,
  authenticated: false,
});
assert.deepEqual(await (await call("/api/home-deals")).json(), []);
assert.equal(cache.size, 0);
for (const c of categories) {
  const offers = [{ image: c.id + "1" }, { image: c.id + "2" }];
  sql
    .prepare(
      "INSERT INTO daily_deal_jobs(day,category,status,offers,updated_at) VALUES(?,?,'ready',?,?)",
    )
    .run(day, c.id, JSON.stringify(offers), now);
}
reads = 0;
const photos = await (
  await call("/api/home-deals", { cookie: "session=test" })
).json();
assert.equal(photos.length, 8);
assert.equal(photos[0].alternate, categories[0].id + "2");
const entry = [...cache.values()][0];
entry.headers.set("Cache-Control", "public, max-age=14400, s-maxage=300");
entry.headers.set("Age", "23");
const hit = await call("/api/home-deals");
assert.equal(
  hit.headers.get("Cache-Control"),
  "public, max-age=300, s-maxage=300",
);
assert.equal(hit.headers.get("Age"), "23");
assert.deepEqual(await hit.json(), photos);
assert.equal(reads, 1);
assert.equal(cache.size, 1);
await readDeals(db, now);
await readDeals(db, now);
assert.equal(reads, 2);
await readDeals(db, now + 300001);
assert.equal(reads, 3);
console.log(
  "Private request isolation, anonymous session and public photo cache tests passed",
);
