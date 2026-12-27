"use client";

import "./track-price.css";

import { useEffect, useState, useRef } from "react";
import type { Product } from "../../lib/products/types";

type Props = {
  onResume?: () => void;
  signedIn: boolean;
  onLoginRequired: () => void;
  product: Product;
  query: string;
  tracked: boolean;
  statusLoading: boolean;
  paused: boolean;
  onTracked: () => Promise<void>;
};

export default function TrackPriceButton({
  onResume,
  signedIn,
  onLoginRequired,
  product,
  query,
  tracked,
  statusLoading,
  paused,
  onTracked
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [targetPrice, setTargetPrice] = useState("");
  const [loading, setLoading] = useState(false);

  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const control = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  useEffect(() => {
    if (!onResume || restored.current || !signedIn || statusLoading || !control.current) return;
    restored.current = true;
    onResume();
    if (!tracked) openForm();
    control.current.scrollIntoView({ block: "center" });
  }, [onResume, signedIn, statusLoading, tracked]);

  if (
    typeof product.price !== "number" ||
    !Number.isFinite(product.price) ||
    product.price <= 0
  ) {
    return null;
  }

  function openForm() {
    if (!signedIn) return onLoginRequired();
    setTargetPrice(
      String(Math.max(1, Math.floor(product.price! * 0.9)))
    );
    setMessage("");
    setExpanded(true);
  }

  async function saveWatch() {
    if (!signedIn) return onLoginRequired();
    if (lock.current) return;

    const price = Number(targetPrice);

    if (
      !targetPrice.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      price > 100000000
    ) {
      setMessage("Please enter a valid target price.");
      return;
    }

    lock.current = true;
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/price-tracking", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query,
          productId: product.id,
          retailer: product.store,
          targetPrice: price
        })
      });

      const raw: unknown = await response.json();

      const data =
        typeof raw === "object" &&
        raw !== null &&
        !Array.isArray(raw)
          ? raw as Record<string, unknown>
          : {};

      if (response.status === 401) {
        setExpanded(false);
        onLoginRequired();
        return;
      }

      if (!response.ok || data.success !== true) {
        setMessage(
          typeof data.message === "string"
            ? data.message
            : "Unable to track this product."
        );
        return;
      }

      await onTracked();
      setExpanded(false);
      setMessage("Product added to your price watchlist.");

    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      lock.current = false;
      setLoading(false);
    }
  }

  return (
    <div ref={control} className="price-track-control">
      <button
        type="button"
        className="price-track-button"
        disabled={loading || tracked || statusLoading}
        aria-expanded={expanded}
        onClick={() => {
          if (expanded) {
            setExpanded(false);
          } else {
            openForm();
          }
        }}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 3v18h18" />
          <path d="m7 8 5 5 4-4 5 5" />
          <path d="M17 14h4v-4" />
        </svg>

        {statusLoading
          ? "Checking..."
          : tracked
            ? paused
              ? "Tracking Paused"
              : "Price Tracked"
            : "Track Price"}
      </button>

      {expanded && (
        <div className="price-track-form">
          <label>
            Target price (INR)
            <input
              type="number"
              min="0.01"
              max="100000000"
              step="0.01"
              value={targetPrice}
              disabled={loading}
              onChange={event =>
                setTargetPrice(event.target.value)
              }
            />
          </label>

          <button
            type="button"
            className="price-track-save"
            disabled={loading}
            onClick={saveWatch}
          >
            {loading ? "Saving..." : "Save Target Price"}
          </button>

          <small>
            Automatic price monitoring and alerts
            are coming soon.
          </small>
        </div>
      )}

      {message && (
        <p className="price-track-message" role="status">
          {message}
        </p>
      )}

    </div>
  );
}
