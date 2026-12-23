
"use client";
import { usePriceTrackingAvailability } from "../lib/price-tracking/use-availability";
import RecentSearches from "./components/RecentSearches";
import ProductGrid from "./components/ProductGrid";

import { FormEvent, useState, useEffect, useRef } from "react";
import type {
  Product,
  MarketplaceResult,
  SearchResponse,
} from "../lib/products/types";
const categories = [
  "Sneakers",
  "Wireless headphones",
  "Women's kurti",
  "Skincare",
  "Smartphones",
  "Watches",
];

export default function Home() {
  const priceTracking = usePriceTrackingAvailability();
  const [query, setQuery] = useState("");
  const [historyRevision, setHistoryRevision] = useState(0);
  const [searched, setSearched] = useState("");
  const [searchResults, setSearchResults] =
    useState<MarketplaceResult[]>([]);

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
  const [user, setUser] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);

  const [authLoading, setAuthLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  const [loggingOut, setLoggingOut] = useState(false);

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
      setProfileOpen(false);
      window.location.href = "/";
    } catch {
      alert("Unable to log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/me", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        const data = (await response.json()) as {
          authenticated?: boolean;
          user?: {
            id: string;
            name: string;
            email: string;
          };
        };

        if (response.ok && data.authenticated && data.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    }

    checkSession();
  }, []);

  const initialSearchHandled = useRef(false);

  useEffect(() => {
    if (initialSearchHandled.current) return;

    initialSearchHandled.current = true;

    const url = new URL(window.location.href);
    const queries = url.searchParams.getAll("q");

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
  }, []);

  async function runSearch(value: string) {
    const cleaned = value.trim();

    if (cleaned.length < 2 || searchLoading) return;

    const requestId = ++searchRequestId.current;

    setSearched(cleaned);
    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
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
        setSearchResults(data.results);
        setLiveProducts(
          data.products ??
          data.results.flatMap(result => result.products)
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
    <main className="shell">
      <nav className="nav">
        <a className="brand" href="#" aria-label="ShopSplit home">
          <span className="brand-mark"><img src="/shopsplit-logo.svg" alt="" width={54} height={54} style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }} /></span>
          <span>
            ShopSplit<span className="dot">.</span>
            <small>Your smarter shopping buddy</small>
          </span>
        </a>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <a
            href="#rewards"
            style={{
              background: "#f0e7fa",
              color: "#8064ad",
              padding: "9px 15px",
              borderRadius: "30px",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            🪙 SplitCoins
          </a>

          {!authLoading && (
            user ? (
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  aria-expanded={profileOpen}
                  onClick={() => setProfileOpen(!profileOpen)}
                  style={{
                    background: "#f0e7fa",
                    color: "#8064ad",
                    border: "none",
                    borderRadius: "30px",
                    padding: "10px 16px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {user.name.charAt(0).toUpperCase()}
                  {" "}{user.name.split(" ")[0]}
                  {" \u25BE"}
                </button>

                {profileOpen && (
                  <div
                    style={{
                      position: "absolute",
                      right: 0,
                      top: "48px",
                      width: "240px",
                      background: "#ffffff",
                      border: "1px solid #e8dff2",
                      borderRadius: "16px",
                      padding: "18px",
                      boxShadow: "0 8px 24px #00000015",
                      zIndex: 1000,
                      overflowWrap: "anywhere",
                    }}
                  >
                    <strong>Welcome, {user.name}!</strong>

                    <p style={{
                      fontSize: "12px",
                      color: "#71647e",
                      marginTop: "6px",
                    }}>
                      {user.email}
                    </p>

                    <hr style={{
                      border: "none",
                      borderTop: "1px solid #eee",
                      margin: "14px 0",
                    }} />

                    <a
                      href="/profile"
                      style={{
                        display: "block",
                        color: "#8064ad",
                        textDecoration: "none",
                        fontWeight: 600,
                        padding: "8px 0",
                        cursor: "pointer",
                      }}
                    >
                      My Profile →
                    </a>
                    <p>My Wallet - Coming soon</p>
                    <a
  href="/dashboard"
  style={{
    display: "block",
    color: "#8064ad",
    textDecoration: "none",
    fontWeight: 600,
    padding: "8px 0",
    cursor: "pointer",
  }}
>
  My Dashboard &rarr;
</a>
<a href="/wishlist"
  style={{
    display: "block",
    color: "#8064ad",
    textDecoration: "none",
    fontWeight: 600,
    padding: "8px 0",
    cursor: "pointer",
  }}
>
  My Wishlist &rarr;
</a>
{priceTracking.enabled && (<a href="/price-tracking"
  style={{
    display: "block",
    color: "#8064ad",
    textDecoration: "none",
    fontWeight: 600,
    padding: "8px 0",
    cursor: "pointer",
  }}
>
  My Price Watchlist &rarr;
</a>)}
                    <a
  href="/search-history"
  style={{
    display: "block",
    color: "#8064ad",
    textDecoration: "none",
    fontWeight: 600,
    padding: "8px 0",
    cursor: "pointer",
  }}
>
  Search History &rarr;
</a>
<p>Settings - Coming soon</p>

                    <hr
                      style={{
                        border: "none",
                        borderTop: "1px solid #eee",
                        margin: "14px 0",
                      }}
                    />

                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      style={{
                        width: "100%",
                        background: "#fff0f2",
                        color: "#b42318",
                        border: "none",
                        borderRadius: "10px",
                        padding: "12px",
                        fontWeight: 600,
                        cursor: loggingOut ? "wait" : "pointer",
                        opacity: loggingOut ? 0.6 : 1,
                      }}
                    >
                      {loggingOut ? "Logging out..." : "Logout"}
                    </button>

                  </div>
                )}
              </div>
            ) : (
              <>
                <a
                  href="/login"
                  style={{
                    color: "#8064ad",
                    fontWeight: 600,
                    textDecoration: "none",
                    padding: "9px 15px",
                  }}
                >
                  Login
                </a>

                <a
                  href="/register"
                  style={{
                    background: "#9673ca",
                    color: "#ffffff",
                    borderRadius: "30px",
                    padding: "9px 18px",
                    fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  Sign Up
                </a>
              </>
            )
          )}

          <span className="beta">INDIA · BETA</span>
        </div>
      </nav>

      <section className="hero">
        <p className="eyebrow">SHOP SMARTER. SAVE MORE.</p>

        <h1>
          One search.<br />
          Endless shopping possibilities.
        </h1>

        <p className="hero-copy">
          Find your favourite products and compare shopping
          options in one place.
        </p>

        <form className="search" onSubmit={submitSearch}>
          <span className="search-icon">⌕</span>

          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search headphones, shoes, skincare..."
            aria-label="Search for a product" minLength={2} maxLength={150} autoComplete="off"
          />

          <button type="submit" disabled={searchLoading || query.trim().length < 2}>
            {searchLoading ? "Searching..." : "Compare prices"} <span aria-hidden="true">→</span>
          </button>
        </form>

        <RecentSearches
  userId={user?.id ?? null}
  revision={historyRevision}
  disabled={searchLoading}
  onSearch={value => {
    setQuery(value);
    void runSearch(value);
  }}
/>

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
          {searchMode === "live" && liveProducts.length > 0 ? (
            <ProductGrid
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
                        rel="noopener noreferrer"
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



      {/* SplitCoins Rewards Banner */}

      <section
        id="rewards"
        style={{
          background:
            "linear-gradient(120deg, #f0e6fa, #fcebf1, #edf3ff)",
          border: "1px solid #e9dff3",
          borderRadius: "22px",
          padding: "26px",
          marginTop: "24px",
          marginBottom: "28px",
          scrollMarginTop: "20px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "20px",
          }}
        >
          <div style={{ flex: "1 1 240px" }}>
            <p className="eyebrow">
              INTRODUCING SPLITCOINS
            </p>

            <h2
              style={{
                color: "#60468a",
                fontSize: "25px",
                margin: "10px 0",
              }}
            >
              Explore more. Earn SplitCoins.
            </h2>

            <p
              style={{
                color: "#71647e",
                fontSize: "14px",
                lineHeight: 1.7,
                maxWidth: "650px",
              }}
            >
              Explore ShopSplit and earn SplitCoins through eligible platform activities when our rewards programme launches. No purchase required.
            </p>

            <span
              style={{
                display: "inline-block",
                background: "#ffffff",
                color: "#8064ad",
                borderRadius: "30px",
                padding: "8px 16px",
                fontSize: "12px",
                fontWeight: 600,
                marginTop: "14px",
              }}
            >
              REWARDS COMING SOON
            </span>
          </div>

          <div
            aria-hidden="true"
            style={{
              fontSize: "65px",
              textAlign: "center",
            }}
          >
            🎁
          </div>
        </div>

        <p
          style={{
            fontSize: "12px",
            color: "#71647e",
            marginTop: "18px",
            lineHeight: 1.6,
          }}
        >
          SplitCoins is an upcoming engagement rewards programme. Rewards will not be linked to purchases or retailer link clicks.
        </p>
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
