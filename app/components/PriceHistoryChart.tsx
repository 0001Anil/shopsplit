"use client";

import { useEffect, useState } from "react";
import { compareWithHistory, formatPaise, indiaDate, rupeesToPaise } from "../../lib/price-tools/calculations";

type Observation = {
  price: number;
  currency: string;
  observed_at: number;
  source: string;
};

type Props = {
  watchId: string;
  targetPrice: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);

function isObservation(value: unknown): value is Observation {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    item.price >= 0 &&
    item.currency === "INR" &&
    typeof item.observed_at === "number" &&
    Number.isSafeInteger(item.observed_at) &&
    item.observed_at > 0 &&
    item.observed_at <= Date.now() &&
    typeof item.source === "string"
  );
}

export default function PriceHistoryChart({
  watchId,
  targetPrice
}: Props) {
  const [days, setDays] = useState(30);
  const [items, setItems] = useState<Observation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setItems([]);

    async function load() {
      try {
        const response = await fetch(
          `/api/price-tracking/history?watchId=${encodeURIComponent(watchId)}&days=${days}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal
          }
        );

        const raw: unknown = await response.json();

        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
          throw new Error("Invalid price history response.");
        }

        const data = raw as Record<string, unknown>;

        if (
          !response.ok ||
          data.success !== true ||
          !Array.isArray(data.observations) ||
          !data.observations.every(isObservation)
        ) {
          throw new Error("Unable to load price history.");
        }

        if (!controller.signal.aborted) {
          setItems(data.observations);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load price history.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [watchId, days, retry]);

  const prices = items.map(item => item.price);
  const latest = items[items.length - 1];
  const providerPrices = items.flatMap(item => {
    const paise = rupeesToPaise(item.price);
    return (item.source === "serpapi" || item.source === "serper") && paise !== null && paise > 0
      ? [{ day: indiaDate(item.observed_at), paise }]
      : [];
  });
  const latestProvider = providerPrices.at(-1);
  const comparison = latestProvider && compareWithHistory(latestProvider.paise, providerPrices, latestProvider.day, days);
  const lowest = items.length ? Math.min(...prices) : 0;
  const highest = items.length ? Math.max(...prices) : 0;

  const width = 600;
  const height = 240;
  const left = 90;
  const right = 20;
  const top = 20;
  const bottom = 40;

  const min = Math.max(
    0,
    Math.min(lowest, targetPrice) * 0.95
  );

  const max = Math.max(highest, targetPrice) * 1.05;
  const range = Math.max(max - min, 1);

  const firstTime = items[0]?.observed_at ?? 0;
  const lastTime = latest?.observed_at ?? firstTime;

  const x = (time: number) =>
    lastTime === firstTime
      ? (left + width - right) / 2
      : left +
        ((time - firstTime) / (lastTime - firstTime)) *
        (width - left - right);

  const y = (price: number) =>
    top + ((max - price) / range) *
    (height - top - bottom);

  const points = items.map(item =>
    `${x(item.observed_at)},${y(item.price)}`
  ).join(" ");

  const date = (time: number) =>
    new Date(time).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });

  return (
    <section className="price-history-panel">
      <div className="price-history-header">
        <h3>Price History</h3>

        <div className="price-history-periods">
          {[7, 30, 90].map(period => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
            >
              {period}D
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p role="status">Loading price history...</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetry(value => value + 1)}
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="price-history-empty">
          <strong>No price history yet</strong>
          <p>
            Recorded prices will appear when matching
            products are found in fresh shopping searches.
          </p>
        </div>
      ) : (
        <>
          <div className="price-history-stats">
            <div>
              <small>Last observed</small>
              <strong>{money(latest.price)}</strong>
            </div>
            <div>
              <small>Lowest observed</small>
              <strong>{money(lowest)}</strong>
            </div>
            <div>
              <small>Highest observed</small>
              <strong>{money(highest)}</strong>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            role="img"
            aria-label="Historical observed prices and current target price"
          >
            {[0, 1, 2, 3, 4].map(index => {
              const price = min + range * index / 4;

              return (
                <g key={index}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y(price)}
                    y2={y(price)}
                    stroke="#e8e2ef"
                  />
                  <text
                    x={left - 8}
                    y={y(price) + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="currentColor"
                  >
                    {money(price)}
                  </text>
                </g>
              );
            })}

            <line
              x1={left}
              x2={width - right}
              y1={y(targetPrice)}
              y2={y(targetPrice)}
              stroke="#269b65"
              strokeWidth="2"
              strokeDasharray="6 5"
            />

            <polyline
              points={points}
              fill="none"
              stroke="#9274ce"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            {items.map(item => (
              <circle
                key={item.observed_at}
                cx={x(item.observed_at)}
                cy={y(item.price)}
                r={items.length > 100 ? 2 : 4}
                fill="#9274ce"
              >
                <title>
                  {date(item.observed_at)}: {money(item.price)}
                </title>
              </circle>
            ))}

            <text
              x={left}
              y={height - 12}
              fontSize="10"
              fill="currentColor"
            >
              {date(firstTime)}
            </text>

            {lastTime !== firstTime && (
              <text
                x={width - right}
                y={height - 12}
                textAnchor="end"
                fontSize="10"
                fill="currentColor"
              >
                {date(lastTime)}
              </text>
            )}
          </svg>

          <div className="price-history-legend">
            <span>Observed price</span>
            <span>Current target: {money(targetPrice)}</span>
          </div>

          <p className="price-history-note">
            {items.length} recorded observations.
            Last observed on {date(latest.observed_at)}.
            Prices may have changed since observation.
          </p>

          {comparison && <p className="price-history-note">
            {comparison.difference === undefined
              ? "At least three earlier days with matching shopping-search prices are needed to assess this discount."
              : `The latest shopping-search price (${latestProvider.day}) is ${comparison.difference === 0 ? "equal to" : `${formatPaise(Math.abs(comparison.difference))} ${comparison.difference > 0 ? "below" : "above"}`} the median of ${comparison.daysObserved} earlier days. Previous low ${formatPaise(comparison.low)}.`}
          </p>}

          <details>
            <summary>View recorded prices</summary>
            <table>
              <thead>
                <tr>
                  <th>Observed on</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.observed_at}>
                    <td>
                      {new Date(item.observed_at)
                        .toLocaleString("en-IN")}
                    </td>
                    <td>{money(item.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
