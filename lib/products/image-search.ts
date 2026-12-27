export const maxImageBytes = 490_000;

export async function readPhoto(request: Request) {
  if (request.headers.get("content-type") !== "image/jpeg" || !request.body ||
    Number(request.headers.get("content-length")) > maxImageBytes) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxImageBytes);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > maxImageBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, length);
    length += value.length;
  }
  if (length < 12 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
      bytes[length - 2] !== 255 || bytes[length - 1] !== 217) return null;
  return new Blob([bytes.subarray(0, length)], { type: "image/jpeg" });
}

export async function findPhotoMatches(photo: Blob, key: string, send = fetch) {
  const payload = new FormData();
  payload.set("image", photo, "product.jpg");
  payload.set("api_key", key);
  // Workers supports manual redirects. Reject any 3xx below without forwarding credentials.
  const options = { signal: AbortSignal.timeout(18_000), redirect: "manual", cache: "no-store" } as const;
  // Use a fixed-length multipart body with its original boundary on Workers.
  const multipart = new Response(payload);
  const upload = await send("https://serpapi.com/image", {
    ...options, method: "POST", headers: multipart.headers, body: await multipart.arrayBuffer(),
  });
  if (!upload.ok) throw new Error("Photo upload unavailable (" + upload.status + ")");
  const { image_id } = await upload.json() as { image_id?: unknown };
  if (typeof image_id !== "string" || !image_id) throw new Error("Missing image reference");
  const params = new URLSearchParams({
    engine: "google_lens", image_id, country: "in", hl: "en", type: "visual_matches",
    safe: "active", api_key: key,
  });
  const response = await send("https://serpapi.com/search.json?" + params, options);
  if (!response.ok) throw new Error("Photo search unavailable (" + response.status + ")");
  const result = await response.json() as { error?: unknown; visual_matches?: unknown };
  if (result.error) throw new Error("Photo search failed");
  const matches = new Map<string, string>();
  for (const item of Array.isArray(result.visual_matches) ? result.visual_matches : []) {
    if (typeof item?.title !== "string") continue;
    const title = item.title.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      .replace(/\s+/g, " ").trim().split(/\s+\|\s+/)[0].slice(0, 150).trim();
    if (title.length >= 2) matches.set(title.toLowerCase(), title);
    if (matches.size === 6) break;
  }
  return [...matches.values()];
}
