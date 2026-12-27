import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import assert from "node:assert/strict";

function load(entry) {
  const mod = {};
  const { outputFiles } = buildSync({
    entryPoints: ["lib/" + entry + ".ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  new Function("module", outputFiles[0].text)(mod);
  return mod.exports;
}
const { amazonLink, amazonTag } = load("affiliate/amazon");
const { getFallbackLinks } = load("products/fallback");
const { normalizeShoppingResponse } = load("products/provider-normalization");
const { normalizeProductDetailsResponse } = load(
  "products/details-normalization",
);
const { resolveSellerOffers } = load("affiliate/seller-links");
const term = "phone & tag=bad";
const [amazon, flipkart] = getFallbackLinks(term);
assert.equal(amazonTag, "shopsplit-21");
assert.equal(new URL(amazon.url).searchParams.get("k"), term);
assert.deepEqual(new URL(amazon.url).searchParams.getAll("tag"), [amazonTag]);
assert.equal(new URL(flipkart.url).searchParams.has("tag"), false);
assert.equal(amazonLink(""), "https://www.amazon.in/?tag=shopsplit-21");
const url = "https://www.amazon.in/item/dp/B012345678/ref=foo?tag=other";
const expected = "https://www.amazon.in/dp/B012345678?tag=shopsplit-21";
assert.equal(amazonLink(term, url), expected);
assert.equal(
  amazonLink(term, "https://amazon.in.invalid/dp/B012345678"),
  amazon.url,
);
const item = {
  title: "Phone",
  source: "Amazon.in",
  link: url,
  price: "₹8,000",
  extracted_price: 8000,
};
const [product] = normalizeShoppingResponse({ shopping_results: [item] });
assert.equal(product.price, 8000);
const { amazonPrice } = load("products/amazon-price");
assert.equal(amazonPrice(undefined, "INR 1,23,456.50"), 123456.5);
assert.equal(amazonPrice(7999, undefined), 7999);
assert.equal(amazonPrice(8000, "$8,000"), null);
assert.equal(amazonPrice(8000, "₹8,000/month"), null);
assert.equal(amazonPrice(undefined, undefined), null);
assert.equal(amazonPrice(8000, "₹9,000"), null);
assert.equal(amazonLink(product.title, product.url), expected);
const details = normalizeProductDetailsResponse({
  product_results: {
    title: item.title,
    stores: [{ ...item, name: "Amazon India", total_price: "₹8,099" }],
  },
});
const [offer] = resolveSellerOffers(details.sellers, {
  amazonEnabled: true,
  amazonTag,
});
assert.equal(offer.affiliateUrl, expected);
assert.equal(offer.price, 8000);
assert.equal(offer.totalPrice, 8099);
assert.equal(offer.retailerStatus, "domain_matched");
const require = createRequire(import.meta.url);
function render(name, props) {
  const mod = {};
  const { outputFiles } = buildSync({
    entryPoints: ["app/components/" + name + ".tsx"],
    bundle: true, write: false, platform: "node", format: "cjs",
    jsx: "automatic", packages: "external", loader: { ".css": "empty" },
  });
  new Function("module", "require", outputFiles[0].text)(mod, require);
  return renderToStaticMarkup(createElement(mod.exports.default, props));
}
const { validateCachedProductDetails } = load("products/details-validation");
assert.equal(validateCachedProductDetails(details).sellers[0].price, 8000);
for (const html of [
  render("ProductGrid", { products: [product], query: "Phone" }),
  render("ProductComparison", { product, details: { ...details, sellers: [offer] } }),
]) {
  assert.ok(html.includes("₹8,000"));
  assert.ok(html.includes('href="' + expected + '"'));
}
console.log("Amazon search, price rendering, tag, destination and offer tests passed.");
