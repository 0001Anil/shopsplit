import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";

const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("database/migrations/05501-public-prices.sql", "utf8"));
sql.exec(
  "CREATE TABLE search_rate_limits(rate_key TEXT PRIMARY KEY, request_count INTEGER, window_started_at INTEGER, expires_at INTEGER)",
);
const db = {
  prepare(query) {
    return {
      bind(...values) {
        const stmt = sql.prepare(query);
        return {
          run: () => stmt.run(...values),
          first: () => stmt.get(...values),
          all: () => ({ results: stmt.all(...values) }),
        };
      },
    };
  },
  batch(queries) {
    return queries.map((q) => q.run());
  },
};
const env = {
  DB: db,
  MARKET_API_KEY: "x".repeat(32),
  MARKET_MEMBER_IDS: "member",
};
let user = null;
function load(path) {
  const result = buildSync({
    entryPoints: [path],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    external: ["@opennextjs/cloudflare", "*/auth/require-user"],
  });
  const mod = {};
  new Function("module", "require", result.outputFiles[0].text)(mod, (name) => {
    if (name === "@opennextjs/cloudflare")
      return { getCloudflareContext: () => ({ env }) };
    if (name.endsWith("/auth/require-user")) return { requireUser: () => user };
    throw Error(name);
  });
  return mod.exports;
}
const { recordPublicPrices, readPrices, publicHistory } = load(
  "lib/products/public-prices.ts",
);
const { matchModel, indiaDay, summarise, dayMs, catalog, queryFor } = load(
  "lib/products/catalog.ts",
);
for (const model of catalog)
  assert.equal(matchModel(queryFor(model)).slug, model.slug);
for (const title of [
  "iPhone 17 Pro 256GB",
  "iPhone 17 256GB case",
  "Galaxy S26+ 256GB",
  "Galaxy S26 256 GB refurbished",
  "Galaxy M06 5G 6GB 128GB",
  "Apple iPhone 17 512GB",
])
  assert.equal(matchModel(title), undefined);
assert.equal(
  indiaDay(Date.parse("2026-08-01T18:30Z")) -
    indiaDay(Date.parse("2026-08-01T18:29Z")),
  1,
);
const now = Date.now();
const p = {
  title: "Apple iPhone 17 256GB",
  price: 80000,
  store: "Shop A",
  currency: "INR",
};
await recordPublicPrices(db, [p], now - dayMs);
await recordPublicPrices(
  db,
  [
    p,
    { ...p, price: 72000 },
    { ...p, store: "Shop B", price: 76500 },
    { ...p, price: 52000, inStock: false },
    { ...p, price: 120 },
  ],
  now,
);
await recordPublicPrices(db, [p], now - 100);
const rows = await readPrices(db);
assert.equal(rows.length, 3);
const stats = summarise(rows, now);
assert.equal(stats.average, 80000);
assert.equal(stats.change, 10);
assert.equal(stats.current.length, 2);
assert.equal(summarise([], now).change, null);
assert.equal(
  summarise(
    [
      { ...rows[0], day: indiaDay(now) - 30, price: 1 },
      { ...rows[0], day: indiaDay(now) - 31, price: 3 },
    ],
    now,
  ).average,
  1,
);
const { calculate, calculators } = load("lib/price-tools/toolkit.ts");
const examples = [
  "2,665.46",
  "1,000",
  "2,125",
  "150",
  "11,199",
  "1,152",
  "B costs less",
  "1,999",
];
Object.values(calculators).forEach((tool, i) => {
  assert.ok(
    calculate(tool, tool.example.map(String)).includes(examples[i]),
    tool.title,
  );
  assert.match(calculate(tool, [""]), /Fill/);
});
assert.match(calculators["emi-calculator"].run(12000, 0, 12), /1,000/);
const { GET } = load("app/api/market/[slug]/route.ts");
const request = (token, slug = "iphone-17") =>
  GET(
    new Request("https://shopsplit.in/api/market/" + slug, {
      headers: token ? { authorization: "Bearer " + token } : {},
    }),
    { params: Promise.resolve({ slug }) },
  );
assert.equal((await request()).status, 401);
assert.equal((await request("wrong")).status, 401);
user = { userId: "other" };
assert.equal((await request()).status, 403);
user = { userId: "member" };
assert.equal((await request()).status, 200);
assert.equal((await request(env.MARKET_API_KEY, "missing")).status, 404);
const data = await (await request(env.MARKET_API_KEY)).json();
assert.equal(data.observations.length, 3);
for (let day = 1; day <= 365; day++) {
  for (let i = 0; i < 5; i++) {
    await recordPublicPrices(
      db,
      [{ ...p, store: "Shop " + i, price: 50000 + day * 10 + i }],
      now - day * dayMs,
    );
  }
}
const allRows = await readPrices(db);
const history = (await publicHistory(db, ["iphone-17"], now)).get("iphone-17");
const full = summarise(allRows, now);
const compact = summarise(history.rows, now);
assert.equal(compact.average, full.average);
assert.equal(compact.change, full.change);
assert.deepEqual(
  compact.current.map((r) => r.price),
  full.current.map((r) => r.price),
);
assert.deepEqual(compact.days, full.days.slice(0, 90));
assert.equal(history.high, Math.max(...full.days.map((d) => d[1])));
assert.equal(history.low, Math.min(...full.days.map((d) => d[1])));
assert.equal(history.total, full.days.length);
assert.equal(history.updated, full.updated);
console.log(
  "Historical rows",
  allRows.length,
  "to",
  history.rows.length + 1,
  "including summary",
);
for (let i = 1; i < 30; i++)
  assert.equal((await request(env.MARKET_API_KEY)).status, 200);
assert.equal((await request(env.MARKET_API_KEY)).status, 429);
console.log("Market, calculator, access and rate limit tests passed.");
