
"use client";
import dynamic from "next/dynamic";
import localFont from "next/font/local";
import Link from "next/link";
import GrowthTools from "./components/GrowthTools";
import ImageSearch from "./components/ImageSearch";
import AdSense from "./components/AdSense";
import { amazonDisclosure } from "../lib/affiliate/amazon";
import "./components/market.css";
import { useHomePhotos, HeroPhotos, CategoryPhotos } from "./components/HomePhotos";
import "./home.css";

import { FormEvent, useState, useEffect, useRef } from "react";
import type {
  Product,
  SearchResponse,
} from "../lib/products/types";

const headingFont = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  weight: "600 700",
  variable: "--font-heading",
  adjustFontFallback: "Times New Roman",
});
import { takeTrackingReturn, type TrackingReturn } from "../lib/price-tracking/login-return";
const RecentSearches = dynamic(() => import("./components/RecentSearches"));
const loadGrid = () => import("./components/ProductGrid");
const ProductGrid = dynamic(loadGrid, {
  loading: () => <section className="live-products" role="status">Loading product results…</section>,
});

const categories = [
  "Sneakers",
  "Wireless headphones",
  "Women's kurti",
  "Skincare",
  "Smartphones",
  "Watches",
];

export default function Home() {
  const photos = useHomePhotos();
  const [query, setQuery] = useState("");
  const [historyRevision, setHistoryRevision] = useState(0);
  const [searched, setSearched] = useState("");

  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [searchMode, setSearchMode] = useState<SearchResponse["mode"]>("links");
  const [searchMessage, setSearchMessage] = useState("");
  const [fallbackLinks, setFallbackLinks] = useState<
    { store: string; url: string }[]
  >([]);

  const [searchLoading, setSearchLoading] = useState(false);

  const [searchError, setSearchError] = useState("");

  const searchRequestId = useRef(0);

  useEffect(() => {
    if (searchLoading || searchError || !searched) return;

    const results = document.querySelector(".live-products");

    if (!results) return;

    const frame = requestAnimationFrame(() => {
      results.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start"
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [searchLoading, searchError, searched]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [user, setUser] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);


  const [loggingOut, setLoggingOut] = useState(false);
  const accountMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeAccountMenu(event: PointerEvent) {
      const menu = accountMenu.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    document.addEventListener("pointerdown", closeAccountMenu);
    return () => document.removeEventListener("pointerdown", closeAccountMenu);
  }, []);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const response = await fetch("/api/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      setUser(null);
      window.location.href = "/";
    } catch {
      alert("Unable to log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function checkSession() {
      try {
        const response = await fetch("/api/me", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        const data = (await response.json()) as {
          authenticated?: boolean;
          user?: {
            id: string;
            name: string;
            email: string;
          };
        };

        if (!controller.signal.aborted && response.ok && data.authenticated && data.user) {
          setUser(data.user);
        }
      } catch {
        // Browsing remains available if account information cannot be loaded.
      } finally {
        if (!controller.signal.aborted) setSessionLoading(false);
      }
    }

    void checkSession();
    return () => controller.abort();
  }, []);

  const initialSearchHandled = useRef(false);
  const [trackingReturn, setTrackingReturn] = useState<TrackingReturn | null>(null);

  useEffect(() => {
    if (initialSearchHandled.current) return;

    const url = new URL(window.location.href);
    const queries = url.searchParams.getAll("q");
    if (!queries.length && sessionLoading) return;
    initialSearchHandled.current = true;
    const pending = takeTrackingReturn();
    if (!queries.length && user && pending && !searchRequestId.current) {
      setQuery(pending.query);
      void runSearch(pending.query, pending);
      return;
    }

    if (queries.length !== 1) return;

    const initialQuery = queries[0].trim();

    if (
      initialQuery.length < 2 ||
      initialQuery.length > 150 ||
      /[\x00-\x1F\x7F]/.test(initialQuery)
    ) {
      return;
    }

    url.searchParams.delete("q");

    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash
    );

    setQuery(initialQuery);
    void runSearch(initialQuery);
  }, [sessionLoading, user]);

  async function runSearch(value: string, pending: TrackingReturn | null = null) {
    const cleaned = value.trim();

    if (cleaned.length < 2 || searchLoading) return;

    const requestId = ++searchRequestId.current;
    setTrackingReturn(pending);
    // Load the grid while the search API is working.
    void loadGrid().catch(() => {});

    setSearched(cleaned);
    setSearchLoading(true);
    setSearchError("");
    setLiveProducts([]);
    setSearchMode("links");
    setSearchMessage("");
    setFallbackLinks([]);

    try {
      const response = await fetch(
        `/api/search?q=${encodeURIComponent(cleaned)}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            "X-ShopSplit-Search": "1",
            "X-ShopSplit-Format": "flat",
          },
        }
      );

      const data = (await response.json()) as SearchResponse & {
        error?: string;
        links?: { store: string; url: string }[];
      };

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || data.message || "Search failed."
        );
      }

      if (requestId === searchRequestId.current) {
        setLiveProducts(
          data.products ??
          data.results?.flatMap(result => result.products) ?? []
        );
        setSearchMode(data.mode);
        setSearchMessage(data.message ?? "");
        setFallbackLinks(data.links ?? []);

        setHistoryRevision(current => current + 1);
      }
    } catch (error) {
      if (requestId === searchRequestId.current) {
        setSearchError(
          error instanceof Error
            ? error.message
            : "Unable to search. Please try again."
        );
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setSearchLoading(false);
      }
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(query);
  }


  return (
    <main className={`shell shop-home ${headingFont.variable}`}>
      <AdSense />
      <nav className="nav">
        <a className="brand" href="#" aria-label="ShopSplit home">
          <span className="brand-mark"><img src="/shopsplit-logo.svg" alt="" width={54} height={54} style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }} /></span>
          <span>
            ShopSplit<span className="dot">.</span>
            <small>Your smarter shopping buddy</small>
          </span>
        </a>

        <div className="shop-nav-actions">
          <div className="home-links">
          <Link className="shop-nav-wallet nav-deals" href="/deals/today" prefetch={false}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M3 3h9l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.3"/></svg>
            Today’s Deals
          </Link>
          <Link className="shop-nav-wallet" href="/price-tools" prefetch={false}>Price tools</Link>
          <Link className="shop-nav-wallet" href="/gifting" prefetch={false}>Gifting</Link>
          <Link className="shop-nav-wallet" href="/gift-cards" prefetch={false}>Gift cards</Link>
          <Link className="shop-nav-wallet" href={user ? "/wallet" : "#rewards"} prefetch={false}>
            SplitCoins
          </Link>
          </div>

          {user ? (
            <details
              className="shop-account-menu"
              ref={accountMenu}
              onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                }
              }}
              onKeyDown={event => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary>{user.name.trim().split(/\s+/)[0] || "Account"}</summary>
              <div className="shop-account-panel">
                <strong>{user.name}</strong>
                <p>{user.email}</p>
                <div className="shop-account-links">
                  {[
                    ["/dashboard", "Dashboard"],
                    ["/profile", "My account"],
                    ["/profile/edit", "Profile settings"],
                    ["/wallet", "SplitCoins wallet"],
                    ["/referrals", "Referral bonus"],
                    ["/wishlist", "Wishlist"],
                    ["/price-tracking", "Price watchlist"],
                    ["/search-history", "Search history"],
                  ].map(([href, label]) => (
                    <Link href={href} key={href} prefetch={false}>{label}</Link>
                  ))}
                </div>
                <button type="button" onClick={handleLogout} disabled={loggingOut}>
                  {loggingOut ? "Logging out..." : "Log out"}
                </button>
              </div>
            </details>
          ) : (
            <>
              <Link href="/login" className="shop-nav-login" prefetch={false}>Log in</Link>
              <Link href="/register" className="account-action" prefetch={false}>Sign up</Link>
            </>
          )}
        </div>
      </nav>

      <section className="hero">
        <div className="hero-heading">
          <HeroPhotos photos={photos} />
          <p className="eyebrow">SHOP SMARTER. SAVE MORE.</p>
          <h1>
            One search. <em>More savings.</em>
          </h1>
        </div>

        <p className="hero-copy">
          Compare prices across stores and find the best deal for you.
        </p>

        <form className="search" onSubmit={submitSearch}>
          <span className="search-icon"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg></span>

          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products or brands"
            aria-label="Search for a product" minLength={2} maxLength={150} autoComplete="off"
          />

          <ImageSearch disabled={searchLoading} onSelect={value => {
            setQuery(value);
            void runSearch(value);
          }} />
          <button type="submit" disabled={searchLoading || query.trim().length < 2}>
            {searchLoading ? "Searching..." : "Compare prices"} <span aria-hidden="true">→</span>
          </button>
        </form>

        {user && <RecentSearches
          userId={user.id}
          revision={historyRevision}
          disabled={searchLoading}
          onSearch={value => {
            setQuery(value);
            void runSearch(value);
          }}
        />}

        <div className="trending">
          <span>Popular searches:</span>
          {categories.map((item) => (
            <button
              key={item} disabled={searchLoading}
              onClick={() => {
                setQuery(item);
                void runSearch(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {!searched && !searchLoading && <CategoryPhotos photos={photos} />}
      <nav className="discovery" aria-label="Shopping resources">
        <Link href="/compare/iphone-17-vs-galaxy-s26" prefetch={false}>Compare phones</Link>
        <Link href="/best/phones-under-15000">Buying guides</Link>
        <Link href="/price-tools#calculators">Calculators</Link>
      </nav>
      {!searched && <GrowthTools disabled={searchLoading} onSearch={value => {
        setQuery(value);
        void runSearch(value);
      }} />}
      {searchLoading && (
        <p
          role="status"
          style={{
            textAlign: "center",
            color: "#8064ad",
            padding: "15px",
            fontWeight: 600,
          }}
        >
          Discovering products across shopping websites...
        </p>
      )}

      {searchError && (
        <p
          role="alert"
          style={{
            background: "#fff0f2",
            color: "#b42318",
            padding: "15px",
            borderRadius: "12px",
            textAlign: "center",
            margin: "15px 0",
          }}
        >
          {searchError}
        </p>
      )}

      {!searchLoading && !searchError && searched && (
        <>
          <p className="product-data-message">{amazonDisclosure}</p>
          {searchMode === "live" && liveProducts.length > 0 ? (
            <ProductGrid
              trackingReturn={trackingReturn}
              signedIn={Boolean(user)}
              sessionLoading={sessionLoading}
              key={searched}
              products={liveProducts}
              query={searched}
              message={searchMessage}
            />
          ) : (
            <section className="live-products">
              <div className="product-results-heading">
                <div>
                  <p className="eyebrow">EXPLORE SHOPPING OPTIONS</p>
                  <h2>Search results for &quot;{searched}&quot;</h2>
                </div>
              </div>

              <p className="product-data-message">
                {searchMessage || "Live products are currently unavailable."}
              </p>

              <div className="store-grid">
                {fallbackLinks.map(link => (
                  <article className="store-card" key={link.store}>
                    <div className="store-body">
                      <h3>{link.store}</h3>
                      <p>Explore products directly on this shopping website.</p>

                      <a
                        className="store-button"
                        href={link.url}
                        target="_blank"
                        rel={link.store === "Amazon" ? "sponsored noopener noreferrer" : "noopener noreferrer"}
                      >
                        Search on {link.store} &rarr;
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}



      <section id="rewards" className="shop-rewards">
        <div>
          <h2>SplitCoins wallet</h2>
          <p>Track your balance and explore <Link href="/referrals" prefetch={false}>referral rewards</Link>. Redemption is coming soon.</p>
        </div>
        <Link className="account-action" href="/wallet" prefetch={false}>View wallet</Link>
      </section>

      <aside className="notice">
        <span className="notice-icon">💡</span>

        <div>
          <strong>Price transparency matters</strong>

          <p>
            ShopSplit helps you discover products and compare listed prices across multiple shopping websites. Prices and availability may change. Always verify product details on the retailer website before purchasing.
          </p>
        </div>
      </aside>

      <section className="how">
        <p className="eyebrow">MADE FOR SMART SHOPPERS</p>

        <div className="benefits">
          <div>
            <span>⌕</span>
            <strong>Search once</strong>
            <small>One product query</small>
          </div>

          <div>
            <span>♡</span>
            <strong>Compare clearly</strong>
            <small>Multiple retailers together</small>
          </div>

          <div>
            <span>↗</span>
            <strong>Shop directly</strong>
            <small>Buy from the retailer</small>
          </div>
        </div>
      </section>

      <footer>
        <div>
          ShopSplit © {new Date().getFullYear()} · Compare
          with confidence.
        </div>


      <div style={{
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: "20px",
          marginTop: "16px",
          fontSize: "13px"
        }}>
          <a href="/about" style={{ color: "inherit" }}>About &amp; shopping guide</a>
          <a href="/privacy" style={{
            color: "inherit",
            textDecoration: "none"
          }}>
            Privacy Policy
          </a>

          <a href="/terms" style={{
            color: "inherit",
            textDecoration: "none"
          }}>
            Terms of Service
          </a>
        </div>
        <p style={{ textAlign: "center", fontSize: "13px", marginTop: "12px" }}>
    Contact us:{" "}
    <a href="mailto:support@shopsplit.in" style={{ color: "inherit" }}>
      support@shopsplit.in
    </a>
  </p>
</footer>
    </main>
  );
}
