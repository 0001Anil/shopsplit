
"use client";

import { FormEvent, useState, useEffect, useRef } from "react";
import type {
  MarketplaceResult,
  SearchResponse,
} from "../lib/products/types";
const stores = [
  {
    name: "Amazon",
    subtitle: "Amazon India",
    className: "amazon",
    url: (q: string) =>
      `https://www.amazon.in/s?k=${encodeURIComponent(q)}&tag=shopsplit-21`,
    note: "Search products on Amazon India.",
  },
  {
    name: "Flipkart",
    subtitle: "Flipkart India",
    className: "flipkart",
    url: (q: string) =>
      `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,
    note: "Search products on Flipkart.",
  },
  {
    name: "Myntra",
    subtitle: "Myntra India",
    className: "myntra",
    url: (q: string) =>
      `https://www.myntra.com/${encodeURIComponent(
        q.trim().replace(/\s+/g, "-")
      )}`,
    note: "Search fashion and lifestyle products on Myntra.",
  },
];

const categories = [
  "Sneakers",
  "Wireless headphones",
  "Women's kurti",
  "Skincare",
  "Smartphones",
  "Watches",
];

export default function Home() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [searchResults, setSearchResults] =
    useState<MarketplaceResult[]>([]);

  const [searchLoading, setSearchLoading] = useState(false);

  const [searchError, setSearchError] = useState("");

  const searchRequestId = useRef(0);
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

  async function runSearch(value: string) {
    const cleaned = value.trim();

    if (!cleaned) return;

    const requestId = ++searchRequestId.current;

    setSearched(cleaned);
    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);

    try {
      const response = await fetch(
        `/api/search?q=${encodeURIComponent(cleaned)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = (await response.json()) as SearchResponse & {
        error?: string;
      };

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || data.message || "Search failed."
        );
      }

      if (requestId === searchRequestId.current) {
        setSearchResults(data.results);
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
          <span className="brand-mark">✿</span>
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
                    <p>Wishlist - Coming soon</p>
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
          Three stores. One smart choice.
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
            aria-label="Search for a product"
          />

          <button type="submit">
            Compare prices <span aria-hidden="true">→</span>
          </button>
        </form>

        <div className="trending">
          <span>Trending:</span>
          {categories.slice(0, 3).map((item) => (
            <button
              key={item}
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
              Your shopping. Your rewards. ✨
            </h2>

            <p
              style={{
                color: "#71647e",
                fontSize: "14px",
                lineHeight: 1.7,
                maxWidth: "650px",
              }}
            >
              We earn through affiliate partnerships.
              With eligible partners, we plan to share
              a little back with you through SplitCoins.
              Because smart shopping deserves rewards.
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
              ✧ REWARDS COMING SOON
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
          Rewards will be available only through eligible
          participating partners. Amazon purchases are
          excluded from the rewards programme.
        </p>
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
          Searching Amazon, Flipkart and Myntra...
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

      <section className="results-heading">
        <div>
          <p className="eyebrow">YOUR SHOPPING SHORTLIST</p>

          <h2>
            {searched
              ? `Search links for “${searched}”`
              : "Compare stores"}
          </h2>

          <p>
            {searched
              ? "Open each store to view its current listings and prices."
              : "Search once to open the same product search across three stores."}
          </p>
        </div>

        <span className="store-count">03 STORES</span>
      </section>

      <section
        className="store-grid"
        aria-label="Shopping store comparison"
      >
        {stores.map((store) => (
          <article className="store-card" key={store.name}>
            <header className={`store-header ${store.className}`}>
              <span className="store-symbol">
                {store.name === "Amazon"
                  ? "a"
                  : store.name === "Flipkart"
                    ? "F"
                    : "M"}
              </span>

              <div>
                <strong>{store.name}</strong>
                <small>{store.subtitle}</small>
              </div>

              <span className="external">↗</span>
            </header>

            <div className="store-body">
              <div
                className="store-illustration"
                aria-hidden="true"
              >
                <span>✧</span>
                <span>🛍️</span>
                <span>✧</span>
              </div>

              <h3>
                {searched
                  ? searched
                  : "Waiting for your search"}
              </h3>


              <p>
                {searchLoading
                  ? "Searching marketplace..."
                  : searched
                    ? searchResults.find(
                      (result) => result.store === store.name
                    )?.message || "Marketplace results unavailable."
                    : store.note}
              </p>


              {searched &&
                searchResults.find(
                  (result) => result.store === store.name
                )?.products[0]?.url ? (
                <>
                  <a
                    className="store-button"
                    href={
                      searchResults.find(
                        (result) => result.store === store.name
                      )?.products[0]?.url
                    }
                    target="_blank"
                    rel={
                      store.name === "Amazon"
                        ? "noopener noreferrer sponsored"
                        : "noopener noreferrer"
                    }
                  >
                    View {store.name} results <span>↗</span>
                  </a>

                  {store.name === "Amazon" && (
                    <p
                      style={{
                        fontSize: "12px",
                        color: "#71647e",
                        textAlign: "center",
                        marginTop: "8px",
                        lineHeight: 1.5,
                      }}
                    >
                      We may earn a commission from
                      qualifying purchases.
                    </p>
                  )}
                </>
              ) : (
                <span className="store-button disabled">
                  Search to get started
                </span>
              )}
            </div>
          </article>
        ))}
      </section>

      <aside className="notice">
        <span className="notice-icon">💡</span>

        <div>
          <strong>Price transparency matters</strong>

          <p>
            ShopSplit currently creates direct store-search
            links. Automatic product listings, matched
            products and live prices will be added after
            authorised merchant feeds or APIs are connected.
            No sample prices are presented as live.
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
            <small>Three stores together</small>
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

        <p
          style={{
            fontSize: "12px",
            color: "inherit",
            textAlign: "center",
            marginTop: "10px",
            lineHeight: 1.6,
          }}
        >
          As an Amazon Associate I earn from qualifying
          purchases.
        </p>
      </footer>
    </main>
  );
}
