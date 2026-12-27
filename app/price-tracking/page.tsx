"use client";
import BackNav from "../components/BackNav";
import { usePriceTrackingAvailability } from "../../lib/price-tracking/use-availability";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { TargetHit } from "../../lib/price-tracking/target-hits";
import "./watchlist.css";

const PriceHistoryChart = dynamic(() => import("../components/PriceHistoryChart"), {
  loading: () => <p role="status">Loading price history…</p>,
});

type Watch = {
  id: string;
  title: string;
  retailer: string;
  image_url: string | null;
  product_url: string;
  initial_price: number;
  latest_price: number | null;
  latest_observed_at: number | null;
  target_price: number;
  currency: string;
  active: number;
  notifications_enabled: number;
};

function isWatch(value: unknown): value is Watch {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.retailer === "string" &&
    typeof item.product_url === "string" &&
    (item.image_url === null ||
      typeof item.image_url === "string") &&
    typeof item.initial_price === "number" &&
    Number.isFinite(item.initial_price) &&
    item.initial_price >= 0 &&
    (item.latest_price === null || (typeof item.latest_price === "number" && Number.isFinite(item.latest_price) && item.latest_price > 0)) &&
    (item.latest_observed_at === null || (typeof item.latest_observed_at === "number" && Number.isSafeInteger(item.latest_observed_at) && item.latest_observed_at > 0)) &&
    typeof item.target_price === "number" &&
    Number.isFinite(item.target_price) &&
    item.target_price > 0 &&
    item.currency === "INR" &&
    (item.active === 0 || item.active === 1) &&
    (item.notifications_enabled === 0 ||
      item.notifications_enabled === 1)
  );
}

function isTargetHit(value: unknown): value is TargetHit {
  if (!value || typeof value !== "object") return false;
  const hit = value as TargetHit;
  return typeof hit.watch_id === "string" && Number.isFinite(hit.price) && hit.price >= 0 &&
    Number.isSafeInteger(hit.observed_at) && hit.observed_at > 0;
}

const alertDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function safeUrl(value: string | null): string | undefined {
  if (!value) return undefined;

  try {
    const url = new URL(value);

    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
    ) {
      return url.href;
    }
  } catch {}

  return undefined;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

export default function PriceTrackingPage() {
  const availability = usePriceTrackingAvailability();

  if (availability.loading) {
    return (
      <main className="price-watchlist-page">
        <section className="price-watchlist-empty">
          <p role="status">Loading...</p>
        </section>
      </main>
    );
  }

  return <PriceTrackingContent
    trackingEnabled={availability.enabled}
    historyEnabled={availability.historyEnabled}
    alertsEnabled={availability.alertsEnabled}
  />;
}

function PriceTrackingContent({
  trackingEnabled,
  historyEnabled,
  alertsEnabled
}: {
  trackingEnabled: boolean;
  historyEnabled: boolean;
  alertsEnabled: boolean;
}) {
  const [items, setItems] = useState<Watch[]>([]);
  const [targetHits, setTargetHits] = useState<TargetHit[]>([]);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loginRequired, setLoginRequired] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] =
    useState<Record<string, string>>({});
  const lock = useRef(false);

  async function loadWatches(signal?: AbortSignal) {
    setError("");

    try {
      const response = await fetch(historyEnabled ? "/api/price-tracking?include=targets" : "/api/price-tracking", {
        cache: "no-store",
        credentials: "same-origin",
        signal
      });

      if (signal?.aborted) return;

      if (response.status === 401) {
        setLoginRequired(true);
        setItems([]);
        setTargetHits([]);
        return;
      }

      const raw: unknown = await response.json();

      if (signal?.aborted) return;

      if (!response.ok || !raw || typeof raw !== "object") {
        throw new Error("Unable to load watches.");
      }

      const data = raw as Record<string, unknown>;

      if (
        data.success !== true ||
        !Array.isArray(data.items) ||
        !data.items.every(isWatch)
      ) {
        throw new Error("Invalid watch data.");
      }

      setItems(data.items);
      setTargetHits(Array.isArray(data.targetHits) ? data.targetHits.filter(isTargetHit) : []);
      setLoginRequired(false);

      setTargets(Object.fromEntries(
        data.items.map(item => [
          item.id,
          String(item.target_price)
        ])
      ));

    } catch {
      if (!signal?.aborted) {
        setItems([]);
        setTargetHits([]);
        setError("Unable to load your price watchlist.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    void loadWatches(controller.signal);

    return () => controller.abort();
  }, [historyEnabled]);

  async function mutate(
    id: string,
    method: "PATCH" | "DELETE",
    changes: Record<string, unknown> = {}
  ) {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/price-tracking", {
        method,
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({id, ...changes})
      });

      if (response.status === 401) {
        setLoginRequired(true);
        setItems([]);
        setTargetHits([]);
        return;
      }

      const raw: unknown = await response.json();

      const data =
        raw && typeof raw === "object"
          ? raw as Record<string, unknown>
          : {};

      if (!response.ok || data.success !== true) {
        throw new Error(
          typeof data.message === "string"
            ? data.message
            : "Unable to update tracking."
        );
      }

      setMessage(
        method === "DELETE"
          ? "Tracked product removed."
          : "Tracking settings updated."
      );

      await loadWatches();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function saveTarget(item: Watch) {
    const price = Number(targets[item.id]);

    if (
      !targets[item.id]?.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      price > 100000000
    ) {
      setError("Please enter a valid target price.");
      return;
    }

    void mutate(item.id, "PATCH", {
      targetPrice: price
    });
  }

  const watchesById = new Map(items.map(item => [item.id, item]));
  const visibleHits = targetHits.flatMap(hit => {
    const watch = watchesById.get(hit.watch_id);
    return watch?.active && hit.price <= watch.target_price ? [{ ...hit, watch }] : [];
  });

  return (
    <main className="price-watchlist-page">
      <header className="price-watchlist-header">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/dashboard">My Dashboard</Link>
      </header>

      <section className="price-watchlist-hero">
        <p>SMARTER SHOPPING</p>
        <h1>My Price Watchlist{!historyEnabled && " - Beta"}</h1>
        <p>{trackingEnabled ? "Save your favourite products and set target prices." : "New tracking is temporarily unavailable. You can still manage or remove existing saved products."}</p>
        <Link href="/">Discover products</Link>
        <Link href="/price-tools" prefetch={false}>Price tools</Link>
      </section>

      {loading ? (
        <p role="status">Loading your price watchlist...</p>
      ) : loginRequired ? (
        <section className="price-watchlist-empty">
          <h2>Log in to view your watchlist</h2>
          <Link href="/login">Log in</Link>
        </section>
      ) : (
        <>
          <div className="price-watchlist-stats">
            <div>
              <strong>{items.length}</strong>
              <span>Tracked products</span>
            </div>
            <div>
              <strong>
                {items.filter(item => item.active === 1).length}
              </strong>
              <span>Active watches</span>
            </div>
            <div>
              <strong>
                {items.filter(item => item.active === 0).length}
              </strong>
              <span>Paused watches</span>
            </div>
          </div>

          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}

          {!error && <section className="price-target-alerts" aria-labelledby="price-target-alerts-title">
            <h2 id="price-target-alerts-title">Price drop alerts</h2>
            {!historyEnabled ? <p>On-site alerts are currently unavailable.</p> : <>
              <p>Alerts appear when the latest matching price seen in the past 24 hours meets your target. Prices update when eligible products appear in fresh shopping searches.</p>
              {visibleHits.length ? <ul>
                {visibleHits.map(hit => <li key={hit.watch_id}>
                  <a href={`#watch-${hit.watch_id}`}>{hit.watch.title}</a> · {hit.watch.retailer}
                  <strong>{money(hit.price)} · Target {money(hit.watch.target_price)}</strong>
                  <small>Observed {alertDate.format(hit.observed_at)} IST</small>
                </li>)}
              </ul> : <p>No recent prices have reached your targets.</p>}
            </>}
          </section>}

          {!items.length && !error && (
            <section className="price-watchlist-empty">
              <h2>No tracked products yet</h2>
              <p>Search for a product and select Track Price.</p>
              <Link href="/">Start exploring</Link>
            </section>
          )}

          <div className="price-watchlist-grid">
            {items.map(item => {
              const image = safeUrl(item.image_url);
              const destination = safeUrl(item.product_url);

              return (
                <article
                  className="price-watch-card"
                  key={item.id}
                  id={`watch-${item.id}`}
                >
                  <div className="price-watch-image">
                    {image ? (
                      <img
                        src={image}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span>Product image unavailable</span>
                    )}
                  </div>

                  <div className="price-watch-content">
                    <span>{item.retailer}</span>
                    <h2>{item.title}</h2>

                    <span className={
                      item.active
                        ? "watch-status active"
                        : "watch-status paused"
                    }>
                      {item.active ? "Active" : "Paused"}
                    </span>

                    <div className="price-watch-values">
                      <div>
                        <small>Initial observed price</small>
                        <strong>{money(item.initial_price)}</strong>
                      </div>
                      <div>
                        <small>Saved target price</small>
                        <strong>{money(item.target_price)}</strong>
                      </div>
                    </div>

                    <div className="growth-watch">
                      {historyEnabled && item.latest_price !== null && item.latest_observed_at !== null ? <>
                        <strong>Latest recorded: {money(item.latest_price)}</strong>
                        <small>{new Date(item.latest_observed_at).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"})} IST · not a live quote</small>
                        <span>{item.latest_price <= item.target_price ? "Last observation reached your target" : money(item.latest_price-item.target_price)+" above target"}</span>
                      </> : <small>No recent recorded price available. Search again to check retailer listings.</small>}
                      <Link href={"/?q="+encodeURIComponent(item.title.slice(0,150))}>Check current listings →</Link>
                    </div>
                    <label>
                      Edit target price (INR)
                      <input
                        type="number"
                        min="0.01"
                        max="100000000"
                        step="0.01"
                        disabled={busy || !trackingEnabled}
                        value={targets[item.id] ?? ""}
                        onChange={event => {
                          const value = event.target.value;
                          setTargets(previous => ({
                            ...previous,
                            [item.id]: value
                          }));
                        }}
                      />
                    </label>

                    {alertsEnabled || item.notifications_enabled === 1 ? (
                      <section className="price-notification-panel">
                      <div className="price-notification-row">
                        <div className="price-notification-copy">
                          <strong>Email price alerts</strong>
                          <small>
                            Save your preference for target-price emails.
                          </small>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-label={`Email price alerts for ${item.title}`}
                          aria-checked={item.notifications_enabled === 1}
                          className={`price-notification-switch ${
                            item.notifications_enabled === 1
                              ? "enabled"
                              : ""
                          }`}
                          disabled={busy || (!alertsEnabled && item.notifications_enabled === 0)}
                          onClick={() => void mutate(
                            item.id,
                            "PATCH",
                            {
                              notificationsEnabled:
                                item.notifications_enabled === 0
                            }
                          )}
                        >
                          <span aria-hidden="true" />
                        </button>
                      </div>

                      <p className="price-notification-status">
                        {item.active === 0
                          ? "Tracking paused. Your preference is saved."
                          : item.notifications_enabled === 1
                            ? "Email alert preference enabled."
                            : "Email alerts disabled."}
                      </p>

                      <small className="price-notification-notice">
                        {alertsEnabled ? "Emails are sent for eligible target prices observed in fresh shopping searches." : "Email delivery is coming soon."}
                      </small>
                    </section>
                    ) : (
                      <section className="price-notification-panel">
                        <strong>Email price alerts</strong>
                        <p>Coming soon</p>
                        <small>
                          Email notifications are not available during Beta.
                        </small>
                      </section>
                    )}

                    <div className="price-watch-actions">
                      <button
                        disabled={busy || !trackingEnabled}
                        onClick={() => saveTarget(item)}
                      >
                        Save target
                      </button>

                      <button
                        disabled={busy || (!trackingEnabled && item.active === 0)}
                        onClick={() => void mutate(
                          item.id,
                          "PATCH",
                          {active: item.active === 0}
                        )}
                      >
                        {item.active ? "Pause" : "Resume"}
                      </button>

                      <button
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(
                            "Remove this tracked product?"
                          )) {
                            void mutate(item.id, "DELETE");
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>

                    {destination && (
                      <a
                        href={destination}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View product
                      </a>
                    )}
                  </div>
                {historyEnabled ? (
                  <details className="price-history-expandable" onToggle={event => {
                    const open = event.currentTarget.open;
                    setExpandedHistory(previous => ({
                      ...previous,
                      [item.id]: open
                    }));
                  }}>
                    <summary>View Price History</summary>
                    {expandedHistory[item.id] && <PriceHistoryChart
                      watchId={item.id}
                      targetPrice={item.target_price}
                    />}
                  </details>
                ) : (
                  <section className="price-history-expandable">
                    <strong>Price History</strong>
                    <p>Coming soon</p>
                  </section>
                )}
                </article>
              );
            })}
          </div>
        </>
      )}

      <footer className="price-watchlist-notice">
        {historyEnabled
          ? "Recorded prices may differ from current retailer prices. Updates depend on eligible fresh shopping searches."
          : "Beta: Save products and set target prices. Automatic price monitoring and price history are not available yet. Initial prices are not guaranteed current prices."}
        {!alertsEnabled && " Email alerts are coming soon."}
      </footer>
    </main>
  );
}
