import BackNav from "./BackNav";
import Link from "next/link";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  catalog,
  queryFor,
  searchUrl,
  summarise,
  dayMs,
  indiaDay,
} from "../../lib/products/catalog";
import { publicHistory } from "../../lib/products/public-prices";
import { guides, comparison } from "../../lib/products/guides";
import "./market.css";
import StoreCompare from "./StoreCompare";
import { amazonLink, amazonDisclosure } from "../../lib/affiliate/amazon";

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const rupees = (n: number) => "₹" + inr.format(n);
const indiaTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
const date = (n: number) => indiaTime.format(n) + " IST";
type Model = (typeof catalog)[number];
function Quote({
  model,
  prices,
  history = false,
  now,
}: {
  model: Model;
  prices: Awaited<ReturnType<typeof publicHistory>>;
  history?: boolean;
  now: number;
}) {
  const summary = prices.get(model.slug);
  const { current, days, average, count, change } = summarise(
    summary?.rows ?? [],
    now,
  );
  const high = summary?.high ?? 0;
  const previous = days.filter(([day]) => day > indiaDay(now) - 90);
  return (
    <article>
      <h2>
        <Link href={"/products/" + model.slug}>{model.name}</Link>
      </h2>
      <p>{model.variant} · All colours</p>
      {current.length ? (
        <>
          <div className="quote">{rupees(current[0].price)} today</div>
          {change !== null && (
            <p>
              {Math.abs(change).toFixed(1)}%{" "}
              {change > 0 ? "below" : change < 0 ? "above" : "different from"}{" "}
              the previous 30-day average
            </p>
          )}
          {current.map((o) => (
            <p key={o.store}>
              {o.store} · <strong>{rupees(o.price)}</strong>{" "}
              {o.price > current[0].price &&
                "(+" + rupees(o.price - current[0].price) + ")"}
              <small>{date(o.observed)}</small>
            </p>
          ))}
        </>
      ) : (
        <p>No matching price recorded today. Search to check availability.</p>
      )}
      {summary && (
        <>
          <small>Updated {date(summary.updated)}</small>
          <p>
            Recorded low {rupees(summary.low)} · High {rupees(high)} across{" "}
            {summary.total} observed days
          </p>
          <p>
            Prior 30 days ·{" "}
            {average
              ? rupees(average) + " average across " + count + " days"
              : "No observations"}
          </p>
        </>
      )}
      <a className="action" href={searchUrl(queryFor(model))}>
        Check retailer offers →
      </a>
      <p>
        <a
          href={amazonLink(queryFor(model))}
          rel="sponsored noopener noreferrer"
          target="_blank"
        >
          Check price on Amazon.in ↗
        </a>
        <small>{amazonDisclosure}</small>
      </p>
      {history ? (
        <>
          <h3>Last 90 days</h3>
          {previous.length === 0 && (
            <p>No matching observations in this period.</p>
          )}
          {previous.map(([day, p]) => (
            <div className="trend" key={day}>
              <time>{new Date(day * dayMs).toISOString().slice(0, 10)}</time>
              <span style={{ width: (100 * p) / high + "%" }} />
              <strong>{rupees(p)}</strong>
            </div>
          ))}
          <Link href="/tools/buy-now-or-wait">Check your target price</Link>
        </>
      ) : (
        <p>
          <Link href={"/price-history/" + model.slug}>View 90-day history</Link>
        </p>
      )}
    </article>
  );
}

export function describe(path: string) {
  const guide = guides.find((g) => g.path === path);
  const model = catalog.find((m) => path.endsWith("/" + m.slug));
  const history = path.startsWith("price-history/");
  const title =
    guide?.title ??
    (model
      ? model.name +
        " " +
        model.variant +
        (history ? " price history" : " prices in India")
      : path === comparison
        ? "iPhone 17 vs Galaxy S26"
        : "Today’s deals");
  const description =
    guide?.intro ??
    (history
      ? "See recorded daily lows, the previous 30-day average and dated retailer prices for " +
        model.name +
        "."
      : (model?.note ??
        "Compare 256 GB flagships and other tracked phones using dated Indian retailer prices. Check costs before ordering."));
  return {
    guide,
    model,
    history,
    title,
    description,
    url: "https://shopsplit.in/" + path,
  };
}
export function marketMetadata(path: string) {
  const { title, description, url } = describe(path);
  return {
    title: title + " | ShopSplit",
    description,
    alternates: { canonical: url },
  };
}
export default async function MarketPage({ path }: { path: string }) {
  const { guide, model, history, title, description, url } = describe(path);
  const compare = path === comparison;
  const now = Date.now();
  const models = model ? [model] : compare ? catalog.slice(0, 2) : catalog;
  let prices: Awaited<ReturnType<typeof publicHistory>> = new Map();
  let unavailable = false;
  if (!guide) {
    try {
      const { env } = await getCloudflareContext({ async: true });
      prices = await publicHistory(
        env.DB,
        models.map((m) => m.slug),
        now,
      );
    } catch {
      unavailable = true;
    }
  }
  const schema = {
    "@context": "https://schema.org",
    "@type": guide ? "Article" : model ? "WebPage" : "CollectionPage",
    name: title,
    headline: title,
    description,
    url,
    inLanguage: "en-IN",
    author: {
      "@type": "Organization",
      name: "ShopSplit",
      url: "https://shopsplit.in/",
    },
  };
  return (
    <main className="market">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
        }}
      />
      <nav>
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/deals/today">Today’s deals</Link>
        <Link href="/price-tools">Calculators</Link>
        <Link href="/price-tracking" prefetch={false}>
          Price alerts
        </Link>
      </nav>
      <header className="hero">
        <p className="eyebrow">
          INDIA /{" "}
          {guide ? "BUYING GUIDE" : history ? "PRICE HISTORY" : "PRICE CHECK"}
        </p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      {path === "compare/amazon-vs-flipkart" && <StoreCompare />}
      {guide ? (
        <>
          <section>
            {guide.steps.map(([heading, text]) => (
              <div key={heading}>
                <h2>{heading}</h2>
                <p>{text}</p>
              </div>
            ))}
            {guide.query && (
              <a className="action" href={searchUrl(guide.query)}>
                Search matching listings →
              </a>
            )}
          </section>
          <Link
            href={
              path.includes("ac-for")
                ? "/tools/electricity-calculator"
                : path.includes("discount")
                  ? "/tools/unit-price-calculator"
                  : "/price-tools#checkout"
            }
          >
            Calculate your costs
          </Link>
        </>
      ) : (
        <>
          {compare && (
            <section>
              <h2>Which one fits your routine?</h2>
              <p>
                Both configurations have 256 GB of storage and support refresh
                rates up to 120 Hz. Start with the Galaxy for a dedicated 3×
                optical zoom. Start with the iPhone if keeping Apple Watch
                compatibility matters. Compare the same delivery date and
                exclude exchange credit.
              </p>
            </section>
          )}
          {unavailable ? (
            <section role="status">
              Price records are temporarily unavailable.{" "}
              <Link href="/">Search stores directly</Link>
            </section>
          ) : (
            <div className="columns">
              {models.map((m) => (
                <Quote
                  key={m.slug}
                  model={m}
                  prices={prices}
                  history={history}
                  now={now}
                />
              ))}
            </div>
          )}
          <div className="columns">
            {models.map((m) => (
              <article key={m.slug}>
                <h2>{m.name} buying notes</h2>
                {!model || history ? <p>{m.note}</p> : null}
                <p>{m.buying}</p>
                <a href={m.source}>Manufacturer specifications</a>
              </article>
            ))}
          </div>
          <section>
            <h2>How these prices work</h2>
            <p>
              ShopSplit samples Google Shopping listings through SerpApi when
              shoppers search. We keep the lowest matching INR price per
              retailer in each search, replacing that store’s earlier reading
              for the same Indian calendar day. Title matching can miss variants
              or include incorrect offers. Verify condition, fees and stock at
              checkout.
            </p>
            <p>
              Daily lows use the latest store readings for each day. The average
              excludes today and missing days. These figures cover our recorded
              sample only. Eligible purchases through retailer links may earn us
              a commission.
            </p>
            <Link href="/membership" prefetch={false}>
              Member price reports and data access
            </Link>
          </section>
        </>
      )}
      <section className="links">
        <h2>Explore ShopSplit</h2>
        {[comparison, ...guides.map((g) => g.path), "deals/today"]
          .filter((p) => p !== path)
          .map((p) => (
            <Link key={p} href={"/" + p}>
              {describe(p).title}
            </Link>
          ))}
        <Link href="/gift-cards">Gift cards</Link>
        <Link href="/about">About and contact</Link>
      </section>
    </main>
  );
}
