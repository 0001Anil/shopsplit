import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser, isSameOrigin } from "../../../lib/auth/require-user";
import { categories, categoryLink, rewardRate, trackedLink, type Bindings } from "../../../lib/affiliate/igp";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "strict-origin" };
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers });
  if (request.headers.get("content-type") !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length")) > 128) return new Response(null, { status: 400, headers });
  const key = new URLSearchParams(await request.text()).get("category");
  const category = categories.find(([name]) => name === key);
  const env = (await getCloudflareContext({ async: true })).env as unknown as Bindings;
  const rate = rewardRate(env);
  const link = category && categoryLink(env, category[0]);
  if (!link || !rate) return new Response(null, { status: 404, headers });
  try {
    const user = await requireUser();
    if (!user) return new Response(null, { status: 303, headers: { ...headers, Location: "/login" } });
    const id = crypto.randomUUID().replaceAll("-", "");
    await user.db.prepare("INSERT INTO igp_clicks(id,user_id,category,rate,campaign) VALUES(?,?,?,?,?)")
      .bind(id, user.userId, key, rate, Number(env.IGP_CAMPAIGN_ID)).run();
    return new Response(null, { status: 303, headers: { ...headers, Location: trackedLink(link, id) } });
  } catch {
    return new Response("Tracking is unavailable. Please try again later.", { status: 503, headers });
  }
}
