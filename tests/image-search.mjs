import test from "node:test";
import assert from "node:assert/strict";
import { readPhoto, maxImageBytes, findPhotoMatches } from "../lib/products/image-search.ts";

const bytes = Uint8Array.from([255,216,255,224,0,16,74,70,73,70,0,1,255,217]);
const photo = new Blob([bytes], { type: "image/jpeg" });
function request(body, type = "image/jpeg") {
  return new Request("https://shopsplit.in/api/image-search", {
    method: "POST", body, headers: { "Content-Type": type }
  });
}

test("image search checks MIME, JPEG boundaries and streamed size", async () => {
  assert.equal((await readPhoto(request(bytes))).size, bytes.length);
  assert.equal(await readPhoto(request(bytes, "image/svg+xml")), null);
  assert.equal(await readPhoto(request(bytes.slice(0,-1))), null);
  assert.equal(await readPhoto(request("not a photo at all")), null);
  assert.equal(await readPhoto(request(new Uint8Array(maxImageBytes+1))), null);
});

test("upload uses a generic name and Lens receives only the provider ID for the photo", async () => {
  const matches = await findPhotoMatches(photo, "private-test-key", async (url, options) => {
    assert.equal(options.redirect, "manual");
    if (options.method === "POST") {
      assert.equal(url, "https://serpapi.com/image");
      const form = await new Response(options.body, {headers: options.headers}).formData();
      assert.equal(form.get("image").name, "product.jpg");
      assert.equal(form.get("api_key"), "private-test-key");
      return Response.json({ image_id: "my-image" });
    }
    const params = new URL(url).searchParams;
    assert.equal(params.get("engine"), "google_lens");
    assert.equal(params.get("image_id"), "my-image");
    assert.equal(params.get("country"), "in");
    assert.equal(params.has("url"), false);
    return Response.json({visual_matches: [
      { title: "Blue\nshoes | Store", link: "https://example.com" },
      { title: "Blue shoes" }, null, { title: "x" }, {title:"Running shoes"}
    ]});
  });
  assert.deepEqual(matches, ["Blue shoes", "Running shoes"]);
});

test("failed uploads never trigger a second request", async () => {
  let calls = 0;
  await assert.rejects(findPhotoMatches(photo, "key", async () => {
    calls++;
    return Response.json({ error: "provider details" });
  }), /Missing image reference/);
  assert.equal(calls, 1);
});

test("empty Lens results are distinct from an upstream failure", async () => {
  const run = result => findPhotoMatches(photo, "key", async (_, options) =>
    Response.json(options.method === "POST" ? { image_id: "ref" } : result));
  assert.deepEqual(await run({}), []);
  await assert.rejects(run({ error: "private provider message" }), /Photo search failed/);
});
