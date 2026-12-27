import Link from "next/link";
import BackNav from "../../components/BackNav";
import { notFound } from "next/navigation";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { categories } from "../../../lib/deals/catalog";
import { readDeals } from "../../../lib/deals/read";
import { catalog, indiaDay, searchUrl } from "../../../lib/products/catalog";
import { amazonDisclosure, isAmazonIndia } from "../../../lib/affiliate/amazon";
import DealPhoto from "../DealPhoto";
import "../deals.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Today’s Deals in India | ShopSplit",
  description:
    "Compare daily offers on phones, laptops, audio, watches, TVs, kitchen appliances, running shoes and luggage.",
  alternates: { canonical: "https://shopsplit.in/deals/today" },
};
const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const money = (v: number) => "₹" + rupees.format(v);
const indiaTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
const date = (time: number) => indiaTime.format(time) + " IST";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if ((await params).slug !== "today") notFound();
  const { env } = await getCloudflareContext({ async: true });
  const now = Date.now();
  const deals = await readDeals(env.DB, now);
  const config = env as typeof env & {
    SPONSOR_NAME?: string;
    SPONSOR_MODEL?: string;
  };
  const sponsored = catalog.find((m) => m.slug === config.SPONSOR_MODEL);
  return (
    <main className="deals-page">
      <nav className="deals-top">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/price-tools">Calculators</Link>
        <Link href="/price-tracking" prefetch={false}>
          Price alerts
        </Link>
      </nav>
      <header className="deals-banner">
        <small>
          INDIA /{" "}
          {new Date(now)
            .toLocaleDateString("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "numeric",
              month: "long",
              year: "numeric",
            })
            .toUpperCase()}
        </small>
        <h1>Today’s deals</h1>
        <p>
          Browse eight categories. We put the biggest listed discounts first,
          then compare ratings and prices. Check the final amount at checkout.
        </p>
      </header>
      <nav className="deals-tabs" aria-label="Deal categories">
        {categories.map((c) => (
          <a href={"#" + c.id} key={c.id}>
            {c.title}
          </a>
        ))}
      </nav>
      {sponsored && config.SPONSOR_NAME && (
        <aside>
          Sponsored by {config.SPONSOR_NAME} ·{" "}
          <a rel="sponsored" href={"/products/" + sponsored.slug}>
            {sponsored.name}
          </a>
        </aside>
      )}
      {categories.map((c) => {
        const data = deals.get(c.id);
        return (
          <section className="deals-section" key={c.id} id={c.id}>
            <div className="deals-title">
              <div>
                <h2>{c.title}</h2>
                {data && (
                  <small>
                    {indiaDay(data.updated) < indiaDay(now)
                      ? "Previous listings · "
                      : ""}
                    {date(data.updated)} · {data.source}
                  </small>
                )}
              </div>
              <a href={searchUrl(c.query)}>Compare more →</a>
            </div>
            {data ? (
              <div className="deals-grid">
                {data.offers.map((o) => {
                  const amazon = isAmazonIndia(o.store);
                  return (
                    <article className="deal-card" key={o.title}>
                      <div className="deal-photo">
                        <DealPhoto
                          key={o.image}
                          image={o.image}
                          title={o.title}
                        />
                      </div>
                      {o.discount > 0 && (
                        <span className="deal-badge">{o.discount}% off</span>
                      )}
                      <small>{o.store}</small>
                      <h3 title={o.title}>{o.title}</h3>
                      <div className="deal-price">
                        <strong>{money(o.price)}</strong>
                        {o.old && <del>{money(o.old)}</del>}
                      </div>
                      <a
                        className="deal-go"
                        href={o.url}
                        target="_blank"
                        rel={
                          amazon
                            ? "sponsored noopener noreferrer"
                            : "noopener noreferrer"
                        }
                      >
                        {amazon
                          ? "Amazon.in (affiliate)"
                          : o.url.startsWith("/")
                            ? "Search ShopSplit"
                            : "View offer"}{" "}
                        ↗
                      </a>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p>
                No recent offers available.{" "}
                <a href={searchUrl(c.query)}>Search {c.title.toLowerCase()}</a>
              </p>
            )}
          </section>
        );
      })}
      <section className="deals-more">
        <h2>Price history</h2>
        <nav className="deals-footer">
          {catalog.map((m) => (
            <Link key={m.slug} href={"/price-history/" + m.slug}>
              {m.name} ↗
            </Link>
          ))}
        </nav>
      </section>
      <footer className="deals-footer">
        Google Shopping via DataForSEO and recent ShopSplit searches. Discounts
        use the previous listing price supplied by the provider. We show up to
        four offers per category and exclude instalments. Prices may change.{" "}
        {amazonDisclosure}
        <Link href="/about">How ShopSplit works</Link>
      </footer>
    </main>
  );
}
