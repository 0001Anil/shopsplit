"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type RecentSearch = {
  id: string;
  query: string;
};

function isRecentSearch(value: unknown): value is RecentSearch {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.query === "string" &&
    item.query.length >= 2 &&
    item.query.length <= 150
  );
}

type RecentSearchesProps = {
  userId: string | null;
  revision: number;
  disabled: boolean;
  onSearch: (query: string) => void;
};

export default function RecentSearches({
  userId,
  revision,
  disabled,
  onSearch,
}: RecentSearchesProps) {
  const [items, setItems] = useState<RecentSearch[]>([]);
  const [loadedUser, setLoadedUser] = useState<string | null>(null);

  useEffect(() => {
    setItems([]);
    setLoadedUser(null);

    if (!userId) return;

    const controller = new AbortController();

    async function loadRecentSearches() {
      try {
        const response = await fetch("/api/search-history?limit=5", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) return;

        const raw: unknown = await response.json();

        if (
          controller.signal.aborted ||
          !raw ||
          typeof raw !== "object"
        ) {
          return;
        }

        const data = raw as Record<string, unknown>;

        if (
          data.success !== true ||
          !Array.isArray(data.items)
        ) {
          return;
        }

        setItems(
          data.items.filter(isRecentSearch).slice(0, 5)
        );

        setLoadedUser(userId);
      } catch {
        // Recent searches must not interrupt shopping.
      }
    }

    void loadRecentSearches();

    return () => controller.abort();
  }, [userId, revision]);

  if (
    !userId ||
    loadedUser !== userId ||
    items.length === 0
  ) {
    return null;
  }

  return (
    <section
      className="recent-searches"
      aria-label="Recent searches"
    >
      <div className="recent-searches-heading">
        <strong>Recent searches</strong>
        <Link href="/search-history">View all</Link>
      </div>

      <div className="recent-searches-list">
        {items.map(item => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onSearch(item.query)}
          >
            <span aria-hidden="true">&#8634;</span>
            {item.query}
          </button>
        ))}
      </div>
    </section>
  );
}
