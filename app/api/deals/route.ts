import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { rankDeals, type CacheRow } from "../../../lib/growth/deals";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const now = Date.now();
    const { results } = await env.DB.prepare(
      "SELECT query, response_json, created_at, expires_at FROM search_cache WHERE provider = 'serpapi' AND expires_at > ? AND created_at >= ? ORDER BY created_at DESC LIMIT 30"
    ).bind(now, now-3600000).all<CacheRow>();
    return NextResponse.json({ success: true, deals: rankDeals(results, now) }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return NextResponse.json({ success: false, deals: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
