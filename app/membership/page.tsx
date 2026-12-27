import BackNav from "../components/BackNav";
import Link from "next/link";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireUser } from "../../lib/auth/require-user";
import { catalog, indiaDay, summarise } from "../../lib/products/catalog";
import { readPrices } from "../../lib/products/public-prices";
import "../components/market.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Member price reports | ShopSplit",
  robots: { index: false },
};
export default async function Membership({
  searchParams,
}: {
  searchParams: Promise<{ drop?: string }>;
}) {
  const requested = Number((await searchParams).drop);
  const threshold =
    Number.isInteger(requested) && requested >= 1 && requested <= 99
      ? requested
      : 10;
  const { env } = await getCloudflareContext({ async: true });
  const account = await requireUser();
  const ids = (env as typeof env & { MARKET_MEMBER_IDS?: string })
    .MARKET_MEMBER_IDS;
  const active =
    account &&
    ids
      ?.split(",")
      .map((s) => s.trim())
      .includes(account.userId);
  const now = Date.now();
  const rows = active
    ? await readPrices(env.DB, undefined, indiaDay(now) - 89)
    : [];
  const alerts = catalog.flatMap((model) => {
    const stats = summarise(
      rows.filter((r) => r.slug === model.slug),
      now,
    );
    return stats.count >= 3 &&
      stats.change !== null &&
      stats.change >= threshold
      ? [{ model, change: stats.change, offer: stats.current[0] }]
      : [];
  });
  return (
    <main className="market">
      <nav>
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/deals/today">Today’s deals</Link>
      </nav>
      <header className="hero">
        <h1>Member price reports</h1>
        <p>
          Review 90 days of retailer observations, compare store averages and
          download the underlying records as JSON.
        </p>
      </header>
      {active && (
        <section>
          <h2>Price drop alerts</h2>
          <form method="get">
            <label>
              Minimum drop (%){" "}
              <input
                name="drop"
                type="number"
                min="1"
                max="99"
                defaultValue={threshold}
                required
              />
            </label>{" "}
            <button type="submit" className="action">
              Check drops
            </button>
          </form>
          <p>
            Bookmark this page to check your threshold on each visit. These
            on-page alerts compare today's low with at least three observed days
            in the previous 30 days.
          </p>
          {alerts.length ? (
            alerts.map(({ model, change, offer }) => (
              <p key={model.slug}>
                <Link href={"/price-history/" + model.slug}>{model.name}</Link>{" "}
                · {change.toFixed(1)}% below average at {offer.store} · ₹
                {offer.price.toLocaleString("en-IN")}
              </p>
            ))
          ) : (
            <p>No qualifying drops at {threshold}% today.</p>
          )}
        </section>
      )}
      {active ? (
        catalog.map((m) => {
          const data = rows.filter(
            (r) => r.slug === m.slug && r.day > indiaDay(now) - 90,
          );
          return (
            <article key={m.slug}>
              <h2>{m.name}</h2>
              {!data.length ? (
                <p>No observations yet.</p>
              ) : (
                Array.from(new Set(data.map((r) => r.store))).map((store) => {
                  const { days } = summarise(
                    data.filter((r) => r.store === store),
                    now,
                  );
                  if (!days.length) return null;
                  const avg =
                    days.reduce((sum, d) => sum + d[1], 0) / days.length;
                  return (
                    <p key={store}>
                      {store} · ₹{avg.toFixed(2)} average over {days.length}{" "}
                      days · ₹{Math.min(...days.map((d) => d[1]))} low
                    </p>
                  );
                })
              )}
              <a href={"/api/market/" + m.slug} download>
                Download report
              </a>
            </article>
          );
        })
      ) : (
        <section>
          <h2>Access by invitation</h2>
          <p>
            Contact us about member access or a data licence. No payment is
            collected here.
          </p>
          {!account && (
            <p>
              <Link href="/login">Sign in to check membership</Link>
            </p>
          )}
          <a href="mailto:support@shopsplit.in?subject=Price%20reports">
            Request access
          </a>
        </section>
      )}
      <section>
        <h2>Price data API</h2>
        <p>
          Licensed clients can request a 90-day report using a bearer key. The
          API returns INR prices with UTC observation timestamps, grouped by
          Indian calendar day. Up to 30 requests per minute per key.
        </p>
        <code>GET /api/market/iphone-17</code>
        <p>Available model IDs · {catalog.map((m) => m.slug).join(", ")}</p>
        <Link href="/price-tracking">Use free price alerts</Link>
      </section>
    </main>
  );
}
