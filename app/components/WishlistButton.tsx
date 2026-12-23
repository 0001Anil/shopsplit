"use client";

import { useState } from "react";
import type { Product } from "../../lib/products/types";

type WishlistButtonProps = {
  product: Product;
  saved: boolean;
  loading: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: (product: Product) => Promise<string>;
};

export default function WishlistButton({
  product,
  saved,
  loading,
  busy,
  disabled,
  onToggle,
}: WishlistButtonProps) {
  const [message, setMessage] = useState("");

  async function handleToggle() {
    if (disabled || loading || busy) return;

    setMessage("");

    try {
      const result = await onToggle(product);
      setMessage(result);
    } catch {
      setMessage("Unable to update wishlist.");
    }
  }

  const label = saved
    ? "Remove from wishlist"
    : "Save to wishlist";

  return (
    <div className="wishlist-control">
      <button
        type="button"
        className={`wishlist-button ${saved ? "is-saved" : ""}`}
        onClick={handleToggle}
        disabled={disabled || loading || busy}
        aria-label={label}
        aria-pressed={saved}
        aria-busy={busy || loading}
        title={label}
      >
        {busy || loading ? (
          <span
            className="wishlist-spinner"
            aria-hidden="true"
          />
        ) : (
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        )}
      </button>

      {message && (
        <small className="wishlist-message" role="status">
          {message}
        </small>
      )}
    </div>
  );
}