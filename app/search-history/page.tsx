"use client";

import BackNav from "../components/BackNav";
import "../account.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type HistoryItem = {
  id: string;
  query: string;
  search_count: number;
  created_at: number;
  last_searched_at: number;
};

function isHistoryItem(value: unknown): value is HistoryItem {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.query === "string" &&
    item.query.length >= 2 &&
    item.query.length <= 150 &&
    typeof item.search_count === "number" &&
    Number.isSafeInteger(item.search_count) &&
    item.search_count >= 1 &&
    typeof item.created_at === "number" &&
    Number.isFinite(item.created_at) &&
    typeof item.last_searched_at === "number" &&
    Number.isFinite(item.last_searched_at) &&
    Math.abs(item.last_searched_at) <= 8640000000000000
  );
}

export default function SearchHistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginRequired, setLoginRequired] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const mutationLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      try {
        const response = await fetch("/api/search-history", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          setLoginRequired(true);
          return;
        }

        const raw: unknown = await response.json();

        if (controller.signal.aborted) return;

        if (!raw || typeof raw !== "object") {
          throw new Error("Invalid response.");
        }

        const data = raw as Record<string, unknown>;

        if (
          !response.ok ||
          data.success !== true ||
          !Array.isArray(data.items) ||
          !data.items.every(isHistoryItem)
        ) {
          throw new Error("Unable to load history.");
        }

        setItems(data.items);
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load search history. Please refresh.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadHistory();

    return () => controller.abort();
  }, []);

  async function removeHistory(id?: string) {
    if (mutationLock.current) return;

    if (!id && !window.confirm(
      "Clear your entire search history? This cannot be undone."
    )) {
      return;
    }

    mutationLock.current = true;
    setBusy(id || "all");
    setError("");

    try {
      const endpoint = id
        ? `/api/search-history?id=${encodeURIComponent(id)}`
        : "/api/search-history?scope=all";

      const response = await fetch(endpoint, {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (response.status === 401) {
        setItems([]);
        setLoginRequired(true);
        return;
      }

      const raw: unknown = await response.json();

      if (
        !response.ok ||
        !raw ||
        typeof raw !== "object" ||
        (raw as Record<string, unknown>).success !== true
      ) {
        throw new Error("Unable to update history.");
      }

      setItems(current =>
        id ? current.filter(item => item.id !== id) : []
      );
    } catch {
      setError("Unable to update search history. Please try again.");
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  }

  return (
    <main className="shell history-page">
      <nav className="wishlist-nav">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/">Continue shopping</Link>
      </nav>

      <section className="wishlist-hero">
        <span>YOUR SHOPPING JOURNEY</span>
        <h1>Search History</h1>
        <p>Rediscover products you explored earlier.</p>
      </section>

      {loading && (
        <p role="status">Loading search history...</p>
      )}

      {error && <p role="alert">{error}</p>}

      {!loading && loginRequired && (
        <section className="wishlist-empty">
          <h2>Your searches, all in one place</h2>
          <p>Log in to access your search history.</p>
          <Link href="/login">Log in</Link>
        </section>
      )}

      {!loading && !loginRequired && !error && items.length === 0 && (
        <section className="wishlist-empty">
          <h2>No recent searches</h2>
          <p>Start exploring products to build your history.</p>
          <Link href="/">Explore products</Link>
        </section>
      )}

      {!loading && !loginRequired && items.length > 0 && (
        <>
          <div className="history-toolbar">
            <p>{items.length} recent searches</p>

            <button
              type="button"
              className="history-clear"
              disabled={busy !== null}
              onClick={() => removeHistory()}
            >
              {busy === "all" ? "Clearing..." : "Clear all history"}
            </button>
          </div>

          <div className="history-list">
            {items.map(item => (
              <article className="history-item" key={item.id}>
                <div className="history-details">
                  <h3>{item.query}</h3>

                  <small>
                    {new Date(item.last_searched_at).toLocaleString("en-IN")}
                  </small>

                  <small>
                    Searched {item.search_count}{" "}
                    {item.search_count === 1 ? "time" : "times"}
                  </small>
                </div>

                <div className="history-actions">
                  <Link
                    href={`/?q=${encodeURIComponent(item.query)}`}
                  >
                    Search again
                  </Link>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => removeHistory(item.id)}
                    aria-label={`Remove search for ${item.query}`}
                  >
                    {busy === item.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              </article>
            ))}
          </div>

          <p className="wishlist-disclaimer">
            Your search history is private to your account.
            You can delete it at any time.
          </p>
        </>
      )}
    </main>
  );
}