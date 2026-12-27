import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser } from "../../../../lib/auth/require-user";
import { catalog, indiaDay } from "../../../../lib/products/catalog";
import { readPrices } from "../../../../lib/products/public-prices";
import { checkRateLimit } from "../../../../lib/products/search-rate-limit";

export const dynamic = "force-dynamic";
function reply(error: string, status: number) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const item = catalog.find((m) => m.slug === slug);
  if (!item) return reply("Unknown model", 404);
  const { env } = await getCloudflareContext({ async: true });
  const config = env as typeof env & {
    MARKET_API_KEY?: string;
    MARKET_MEMBER_IDS?: string;
  };
  const auth = request.headers.get("authorization");
  let bucket = "api";
  if (auth) {
    if (
      !config.MARKET_API_KEY ||
      config.MARKET_API_KEY.length < 32 ||
      auth !== "Bearer " + config.MARKET_API_KEY
    )
      return reply("Invalid credentials", 401);
  } else {
    const account = await requireUser();
    if (!account) return reply("Sign in or supply a bearer key", 401);
    if (
      !config.MARKET_MEMBER_IDS?.split(",")
        .map((id) => id.trim())
        .includes(account.userId)
    )
      return reply("Membership required", 403);
    bucket = "member:" + account.userId;
  }
  const limit = await checkRateLimit(env.DB, "market:" + bucket, 30, 60000);
  if (!limit.allowed) return reply("Too many requests", 429);
  const now = Date.now();
  const observations = (await readPrices(env.DB, slug, indiaDay(now) - 89))
    .filter((r) => r.day > indiaDay(now) - 90)
    .map((r) => ({
      store: r.store,
      price: r.price,
      observedAt: new Date(r.observed).toISOString(),
    }));
  return Response.json(
    {
      slug,
      model: item.name,
      variant: item.variant,
      currency: "INR",
      source: "Google Shopping via SerpApi",
      observations,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": 'attachment; filename="' + slug + '.json"',
      },
    },
  );
}
