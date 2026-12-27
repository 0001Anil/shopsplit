import { homeResponse } from "./deals/home";

type Context = Pick<ExecutionContext, "waitUntil">;
type EdgeCache = Pick<Cache, "match" | "put">;

// No user state or request headers are copied into shared entries.
async function photos(
  url: URL,
  db: D1Database,
  ctx: Context,
  cache: EdgeCache,
) {
  const key = new Request(
    url.origin + "/api/home-deals?public-v2=" + Math.floor(Date.now() / 300000),
  );
  const cached = await cache.match(key).catch(() => undefined);
  if (cached) {
    // The zone's browser TTL can override max-age on cache hits.
    // Preserve Age so the browser only keeps the remaining five-minute window.
    const response = new Response(cached.body, cached);
    response.headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
    return response;
  }
  const response = await homeResponse(db);
  if (response.headers.get("Cache-Control")?.startsWith("public")) {
    ctx.waitUntil(
      cache.put(key, response.clone()).catch(() => {
        console.warn("Homepage photo cache write failed");
      }),
    );
  }
  return response;
}

export function publicRequest(
  request: Request,
  db: D1Database,
  ctx: Context,
  cache: EdgeCache,
) {
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.pathname === "/api/home-deals" && !url.search)
    return photos(url, db, ctx, cache);
  if (
    url.pathname === "/api/me" &&
    !request.headers.has("Authorization") &&
    !request.headers.has("Cookie")
  ) {
    return Response.json(
      { success: true, authenticated: false, user: null },
      {
        headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
      },
    );
  }
}
