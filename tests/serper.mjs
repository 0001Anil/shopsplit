import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { refreshWatchedPrices, matchWatch } from "../lib/price-tracking/serper-refresh.ts";
import { normalizeSerper } from "../lib/products/providers/serper.ts";

const row = {
  source: "Store A", productId: "17755277695162489284", title: "Phone 128GB",
  price: "\u20b91,23,000.50"
};
const shopping = [
  row, { ...row, source: "Store B", price: "INR 120000" },
  { ...row, source: "Store C", title: "Phone 256GB" },
  { ...row, source: "Store D", productId: "123" },
  ...["$100", "INR 2,00", "INR 100/month", "INR 0"].map(price => ({ ...row, price })),
  { ...row, productId: undefined }, { ...row, source: "Amazon.in" }
];
const products = normalizeSerper({ shopping });
assert.equal(products.length, 4);
const watch = {product_id: "serpapi-" + row.productId, title: row.title, retailer: row.source};
assert.equal(matchWatch(watch, products).price, 123000.50);
assert.equal(matchWatch(watch, [...products, {...products[0], price: 100}]), null);
for (const retailer of ["Store C", "Store D", "Unknown"]) {
  assert.equal(matchWatch({...watch, retailer}, products), null);
}

const sql = new DatabaseSync(":memory:");
sql.exec("CREATE TABLE users (id TEXT PRIMARY KEY)");
for (const file of ["04518-shopping-infrastructure", "05001-price-tracking"]) {
  sql.exec(readFileSync("database/migrations/" + file + ".sql", "utf8"));
}
const DB = {
  prepare(statement) {
    const query = sql.prepare(statement);
    return { bind: (...params) => ({
      first: async () => query.get(...params),
      all: async () => ({results:query.all(...params)}),
      run: async () => ({meta:query.run(...params)})
    }) };
  }
};
const env = {DB, SERPER_API_KEY:"test", PRICE_TRACKING_ENABLED:"true", PRICE_HISTORY_ENABLED:"true"};
let calls = 0;
const original = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, "https://google.serper.dev/shopping");
    assert.equal(options.headers["X-API-KEY"], "test");
    assert.deepEqual(JSON.parse(options.body), {q:row.title,gl:"in",hl:"en"});
    return Response.json({ shopping });
  };
  await refreshWatchedPrices(env);
  assert.equal(calls, 0);
  for (const [index, store] of ["Store A","Store A","Store B","Store C","Store D"].entries()) {
    const id = String(index);
    sql.prepare("INSERT INTO users VALUES (?)").run(id);
    sql.prepare(`INSERT INTO price_watches
      (id,user_id,product_id,retailer,title,product_url,initial_price,target_price,notifications_enabled,created_at,updated_at)
      VALUES (?,?,?,?,?,'https://example.com',150000,130000,1,1,1)`).run(id,id,watch.product_id,store,row.title);
  }
  await refreshWatchedPrices({...env, PRICE_HISTORY_ENABLED:"false"});
  await refreshWatchedPrices({...env, SERPER_API_KEY:""});
  assert.equal(calls, 0);
  await Promise.all([refreshWatchedPrices(env), refreshWatchedPrices(env)]);
  await refreshWatchedPrices(env);
  assert.equal(calls, 1);
  const prices = sql.prepare("SELECT * FROM price_observations ORDER BY retailer").all();
  assert.deepEqual(prices.map(p => p.price), [123000.50,120000]);
  assert.ok(prices.every(p => p.product_id === watch.product_id && p.source === "serper"));
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM price_alerts").get().n, 3);
  sql.exec("UPDATE search_rate_limits SET expires_at=0 WHERE rate_key LIKE 'serper:watch:%'");
  for (const [key, limit] of [["serper:daily",40],["serper:trial",1200]]) {
    sql.prepare("UPDATE search_rate_limits SET request_count=? WHERE rate_key=?").run(limit,key);
    await refreshWatchedPrices(env);
    assert.equal(calls, 1);
    sql.prepare("UPDATE search_rate_limits SET request_count=1 WHERE rate_key=?").run(key);
  }
  await refreshWatchedPrices(env);
  assert.equal(calls, 2);
} finally {
  globalThis.fetch = original;
  sql.close();
}
