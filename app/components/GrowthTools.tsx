"use client";
import { useEffect, useState, type FormEvent } from "react";
import { parseProductLink } from "../../lib/growth/product-link";
import type { Deal } from "../../lib/growth/deals";
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export default function GrowthTools({ disabled, onSearch }: { disabled: boolean; onSearch: (query: string) => void }) {
  const [pendingInvite, setPendingInvite] = useState(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [status, setStatus] = useState("Loading recent listings…");
  useEffect(() => {
    try { setPendingInvite(/^[a-f0-9]{24}$/.test(localStorage.getItem("shopsplit:invite") || "")); } catch {}
    const ctl = new AbortController();
    fetch("/api/deals", { signal: ctl.signal }).then(async r => {
      if (!r.ok) throw Error();
      const data = await r.json() as {deals?: Deal[]};
      if (!Array.isArray(data.deals)) throw Error();
      setDeals(data.deals);
      setStatus(data.deals.length ? "" : "No recent listing discounts yet. Check back after more product searches.");
    }).catch(() => { if (!ctl.signal.aborted) setStatus("Deals are temporarily unavailable."); });
    return () => ctl.abort();
  }, []);
  function compare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = parseProductLink(url);
    if (!parsed) { setError("Paste a full HTTPS Amazon.in, Flipkart or Myntra product URL (not a shortened link)."); return; }
    const query = name.trim() || parsed.query;
    if (query.length < 2 || query.length > 150) { setError("Enter the exact product name and model shown on the listing."); return; }
    setError("");
    onSearch(query);
  }
  return <section className="growth-section" aria-label="Shopping tools">
    <div className="growth-top">
      <div className="growth-panel">
        <h2>Compare a product link</h2>
        <p>Paste a retailer product URL. Confirm the model and variant before comparing similar listings.</p>
        <form className="growth-form" onSubmit={compare}>
          <label>Product URL<input type="url" required maxLength={2048} placeholder="https://www.amazon.in/..." value={url} onChange={e => { setUrl(e.target.value); setName(parseProductLink(e.target.value)?.query || ""); setError(""); }} /></label>
          <label>Product name / model<input maxLength={150} value={name} onChange={e => setName(e.target.value)} placeholder="Exact model, size or colour" /></label>
          <button disabled={disabled} type="submit">Compare listings</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </div>
      <div className="growth-panel growth-invite">
        <h2>Invite friends</h2><p>Share your personal ShopSplit invite link and track verified new sign-ups.</p>
        <a className="growth-button" href="/referrals">My referrals →</a>
        <a href="/price-tracking">View my price watchlist →</a>
      </div>
    </div>
    <div className="growth-panel">
      <h2>Trending deals</h2><p>Recent listing discounts, ranked by advertised savings. Prices and offers may change.</p>
      {status && <p role="status">{status}</p>}
      <div className="growth-deals">{deals.map(d => <article key={d.store + ":" + d.id}>
        {d.image && <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
        <small>{d.store} · {d.discount}% listed discount</small>
        <h3>{d.title}</h3><div><strong>{money(d.price)}</strong> <del>{money(d.originalPrice)}</del></div>
        <small>Observed {new Date(d.observedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })} IST</small>
        <button disabled={disabled} onClick={() => onSearch(d.query)}>Compare deal</button>
      </article>)}</div>
    </div>
  </section>;
}
