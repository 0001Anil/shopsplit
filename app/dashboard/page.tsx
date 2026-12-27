"use client";
import BackNav from "../components/BackNav";
import "../account.css";
import { usePriceTrackingAvailability } from "../../lib/price-tracking/use-availability";

import { useEffect, useState } from "react";
import Link from "next/link";

type DashboardData = {
  success: true;
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
  };
  statistics: {
    wishlistCount: number;
    uniqueSearches: number;
    totalSearches: number;
  };
};

function isDashboardData(value: unknown): value is DashboardData {
  if (!value || typeof value !== "object") return false;

  const data = value as Record<string, unknown>;

  if (
    data.success !== true ||
    !data.user ||
    typeof data.user !== "object" ||
    !data.statistics ||
    typeof data.statistics !== "object"
  ) {
    return false;
  }

  const user = data.user as Record<string, unknown>;
  const stats = data.statistics as Record<string, unknown>;

  return (
    typeof user.id === "string" &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    typeof user.emailVerified === "boolean" &&
    [
      stats.wishlistCount,
      stats.uniqueSearches,
      stats.totalSearches
    ].every(value =>
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    )
  );
}

export default function DashboardPage() {
  const priceTracking = usePriceTrackingAvailability();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginRequired, setLoginRequired] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const response = await fetch("/api/dashboard", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal
        });

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          setLoginRequired(true);
          return;
        }

        const result: unknown = await response.json();

        if (controller.signal.aborted) return;

        if (!response.ok || !isDashboardData(result)) {
          throw new Error("Invalid dashboard response.");
        }

        setData(result);

      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load your dashboard. Please refresh.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => controller.abort();
  }, []);

  return (
    <main className="shell dashboard-page">
      <nav className="wishlist-nav">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/">Continue shopping</Link>
      </nav>

      {loading && (
        <p role="status">Loading your dashboard...</p>
      )}

      {error && (
        <section className="wishlist-empty">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </section>
      )}

      {!loading && loginRequired && (
        <section className="wishlist-empty">
          <h2>Your personal shopping space</h2>
          <p>Log in to access your ShopSplit dashboard.</p>
          <Link href="/login">Log in</Link>
        </section>
      )}

      {data && !loading && !loginRequired && (
        <>
          <section className="dashboard-hero">
            <div className="dashboard-avatar" aria-hidden="true">
              {Array.from(data.user.name.trim())[0]?.toUpperCase() || "S"}
            </div>

            <div className="dashboard-profile">
              <span>YOUR PERSONAL SHOPPING SPACE</span>
              <h1>Welcome, {data.user.name}!</h1>
              <p>{data.user.email}</p>

              {data.user.emailVerified && (
                <span className="dashboard-verified">
                  &#10003; Verified account
                </span>
              )}
            </div>
          </section>

          <section
            className="dashboard-stats"
            aria-label="Shopping statistics"
          >
            <article className="dashboard-stat">
              <span aria-hidden="true">&#9825;</span>
              <strong>{data.statistics.wishlistCount}</strong>
              <p>Saved products</p>
            </article>

            <article className="dashboard-stat">
              <span aria-hidden="true">&#8981;</span>
              <strong>{data.statistics.uniqueSearches}</strong>
              <p>Unique searches</p>
            </article>

            <article className="dashboard-stat">
              <span aria-hidden="true">&#8634;</span>
              <strong>{data.statistics.totalSearches}</strong>
              <p>Recorded searches</p>
            </article>
          </section>

          <section className="dashboard-shortcuts">
            <h2>Your shopping activity</h2>

            <Link
              href="/wishlist"
              className="dashboard-shortcut"
            >
              <span aria-hidden="true">&#9825;</span>
              <div>
                <h3>My Wishlist</h3>
                <p>Explore and manage your saved products.</p>
              </div>
              <span aria-hidden="true">&rarr;</span>
            </Link>

            {(<Link
              href="/price-tracking"
              className="dashboard-shortcut"
            >
              <span aria-hidden="true">&#8595;</span>
              <div>
                <strong>Price Watchlist</strong>
                <p>Manage tracked products and target prices.</p>
              </div>
              <span aria-hidden="true">&rarr;</span>
            </Link>)}


            <Link
              href="/search-history"
              className="dashboard-shortcut"
            >
              <span aria-hidden="true">&#8634;</span>
              <div>
                <h3>Search History</h3>
                <p>Rediscover your previous searches.</p>
              </div>
              <span aria-hidden="true">&rarr;</span>
            </Link>

            <Link
              href="/"
              className="dashboard-shortcut"
            >
              <span aria-hidden="true">&#8981;</span>
              <div>
                <h3>Explore Products</h3>
                <p>Discover products and compare prices.</p>
              </div>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </section>

          <section className="dashboard-rewards">
            <h2>SplitCoins wallet</h2>
            <p>Check your balance and <Link href="/referrals" prefetch={false}>referral bonus</Link>. Redemption is coming soon.</p>
            <Link className="account-action" href="/wallet" prefetch={false}>View wallet</Link>
          </section>

          <p className="wishlist-disclaimer">
            Search statistics reflect your currently retained
            search history.
          </p>
        </>
      )}
    </main>
  );
}
