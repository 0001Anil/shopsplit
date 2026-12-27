import assert from "node:assert/strict";
import { categories, categoryLink } from "../lib/affiliate/igp.ts";

// Reserved test domain only. No network requests.
const env = { IGP_LINK_HOST: "test.invalid", IGP_ENABLED: "true" };
for (const [key] of categories) {
  assert.equal(categoryLink(env, key), null);
  const raw = "https://test.invalid/" + key + "?a=%2F+b";
  assert.equal(categoryLink({ ...env, ["IGP_LINK_" + key]: raw }, key), raw);
  assert.equal(categoryLink({ ...env, IGP_ENABLED: "false", ["IGP_LINK_" + key]: raw }, key), null);
}
for (const raw of ["bad", "http://test.invalid/x", "https://test.invalid.evil.invalid/x",
  "https://a@test.invalid/x", "https://test.invalid:8080/x", "https://test.invalid/"]) {
  assert.equal(categoryLink({ ...env, IGP_LINK_CAKES: raw }, "CAKES"), null);
}
