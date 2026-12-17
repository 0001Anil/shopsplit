 "use client";

import { FormEvent, useState } from "react";

const stores = [
  {
    name: "Amazon",
    subtitle: "Amazon India",
    className: "amazon",
    url: (q: string) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}`,
    note: "Search products on Amazon India.",
  },
  {
    name: "Flipkart",
    subtitle: "Flipkart India",
    className: "flipkart",
    url: (q: string) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,
    note: "Search products on Flipkart.",
  },
  {
    name: "Myntra",
    subtitle: "Myntra India",
    className: "myntra",
    url: (q: string) => `https://www.myntra.com/${encodeURIComponent(q.trim().replace(/\s+/g, "-"))}`,
    note: "Search fashion and lifestyle products on Myntra.",
  },
];

const categories = ["Sneakers", "Wireless headphones", "Women's kurti", "Skincare", "Smartphones", "Watches"];

export default function Home() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = query.trim();
    if (cleaned) setSearched(cleaned);
  }

  return (
    <main className="shell">
      <nav className="nav">
        <a className="brand" href="#" aria-label="ShopSplit home">
          <span className="brand-mark">✿</span>
          <span>ShopSplit<span className="dot">.</span><small>Your smarter shopping buddy</small></span>
        </a>
        <span className="beta">INDIA · BETA</span>
      </nav>

      <section className="hero">
        <p className="eyebrow">SHOP SMARTER. SAVE MORE.</p>
        <h1>One search.<br />Three stores. One smart choice.</h1>
        <p className="hero-copy">Find your favourite products and compare shopping options in one place.</p>
        <form className="search" onSubmit={submitSearch}>
          <span className="search-icon">⌕</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search headphones, shoes, skincare..."
            aria-label="Search for a product"
          />
          <button type="submit">Compare prices <span aria-hidden="true">→</span></button>
        </form>
        <div className="trending"><span>Trending:</span>{categories.slice(0, 3).map((item) =>
          <button key={item} onClick={() => { setQuery(item); setSearched(item); }}>{item}</button>
        )}</div>
      </section>

      <section className="results-heading">
        <div>
          <p className="eyebrow">YOUR SHOPPING SHORTLIST</p>
          <h2>{searched ? `Search links for “${searched}”` : "Compare stores"}</h2>
          <p>{searched ? "Open each store to view its current listings and prices." : "Search once to open the same product search across three stores."}</p>
        </div>
        <span className="store-count">03 STORES</span>
      </section>

      <section className="store-grid" aria-label="Shopping store comparison">
        {stores.map((store) => (
          <article className="store-card" key={store.name}>
            <header className={`store-header ${store.className}`}>
              <span className="store-symbol">{store.name === "Amazon" ? "a" : store.name === "Flipkart" ? "F" : "M"}</span>
              <div><strong>{store.name}</strong><small>{store.subtitle}</small></div>
              <span className="external">↗</span>
            </header>
            <div className="store-body">
              <div className="store-illustration" aria-hidden="true">
                <span>✧</span><span>🛍️</span><span>✧</span>
              </div>
              <h3>{searched ? searched : "Waiting for your search"}</h3>
              <p>{store.note}</p>
              {searched ? (
                <a className="store-button" href={store.url(searched)} target="_blank" rel="noreferrer">
                  View {store.name} results <span>↗</span>
                </a>
              ) : (
                <span className="store-button disabled">Search to get started</span>
              )}
            </div>
          </article>
        ))}
      </section>

      <aside className="notice">
        <span className="notice-icon">💡</span>
        <div><strong>Price transparency matters</strong>
          <p>ShopSplit currently creates direct store-search links. Automatic product listings, matched products and live prices will be added after authorised merchant feeds or APIs are connected. No sample prices are presented as live.</p>
        </div>
      </aside>

      <section className="how">
        <p className="eyebrow">MADE FOR SMART SHOPPERS</p>
        <div className="benefits">
          <div><span>⌕</span><strong>Search once</strong><small>One product query</small></div>
          <div><span>♡</span><strong>Compare clearly</strong><small>Three stores together</small></div>
          <div><span>↗</span><strong>Shop directly</strong><small>Buy from the retailer</small></div>
        </div>
      </section>
      <footer>ShopSplit © {new Date().getFullYear()} · Compare with confidence.</footer>
    </main>
  );
}