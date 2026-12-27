"use client";

import BackNav from "../components/BackNav";
import "../account.css";
import { useEffect, useState } from "react";
import Link from "next/link";

type WishlistItem = {
  id: string;
  product_id: string;
  retailer: string;
  title: string;
  price: number | null;
  currency: string;
  image_url: string | null;
  product_url: string | null;
  created_at: number;
  updated_at: number;
};

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;

  try {
    const url = new URL(value);

    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function isWishlistItem(value: unknown): value is WishlistItem {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.product_id === "string" &&
    typeof item.title === "string" &&
    typeof item.retailer === "string" &&
    item.currency === "INR" &&
    (
      item.price === null ||
      (
        typeof item.price === "number" &&
        Number.isFinite(item.price) &&
        item.price >= 0
      )
    ) &&
    (item.image_url === null || typeof item.image_url === "string") &&
    (item.product_url === null || typeof item.product_url === "string") &&
    typeof item.created_at === "number" &&
    typeof item.updated_at === "number"
  );
}

export default function WishlistPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginRequired, setLoginRequired] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadWishlist() {
      try {
        const response = await fetch("/api/wishlist", {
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
          !Array.isArray(data.items)
        ) {
          throw new Error("Unable to load wishlist.");
        }

        setItems(data.items.filter(isWishlistItem));
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load your wishlist. Please refresh.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadWishlist();

    return () => controller.abort();
  }, []);

  async function removeItem(id: string) {
    if (removing) return;

    setRemoving(id);
    setError("");

    try {
      const response = await fetch("/api/wishlist", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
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
        throw new Error("Unable to remove item.");
      }

      setItems(current => current.filter(item => item.id !== id));
    } catch {
      setError("Unable to remove product. Please try again.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <main className="shell wishlist-page">
      <nav className="wishlist-nav">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/">Continue shopping</Link>
      </nav>

      <section className="wishlist-hero">
        <span>YOUR PERSONAL COLLECTION</span>
        <h1>My Wishlist</h1>
        <p>Save what you love. Shop when you are ready.</p>
      </section>

      {loading && (
        <p role="status">Loading your wishlist...</p>
      )}

      {error && <p role="alert">{error}</p>}

      {!loading && loginRequired && (
        <section className="wishlist-empty">
          <h2>Make it yours</h2>
          <p>Log in to access your saved products.</p>
          <Link href="/login">Log in</Link>
        </section>
      )}

      {!loading && !loginRequired && !error && items.length === 0 && (
        <section className="wishlist-empty">
          <h2>Your wishlist is empty</h2>
          <p>Tap the heart on any product to save it here.</p>
          <Link href="/">Explore products</Link>
        </section>
      )}

      {!loading && !loginRequired && items.length > 0 && (
        <>
          <p>{items.length} saved products</p>

          <div className="wishlist-grid">
            {items.map(item => {
              const image = safeUrl(item.image_url);
              const destination = safeUrl(item.product_url);

              return (
                <article className="wishlist-item" key={item.id}>
                  <div className="wishlist-item-image">
                    {image ? (
                      <img
                        src={image}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={event => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <span>Image unavailable</span>
                    )}
                  </div>

                  <div className="wishlist-item-body">
                    <small>{item.retailer}</small>
                    <h3>{item.title}</h3>

                    <strong>
                      {item.price === null
                        ? "Price unavailable"
                        : new Intl.NumberFormat("en-IN", {
                            style: "currency",
                            currency: "INR",
                            maximumFractionDigits: 2,
                          }).format(item.price)}
                    </strong>

                    <small>Price when saved</small>

                    {destination && (
                      <a
                        href={destination}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View product
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={removing !== null}
                      onClick={() => removeItem(item.id)}
                    >
                      {removing === item.id
                        ? "Removing..."
                        : "Remove"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="wishlist-disclaimer">
            Saved prices may change. Verify current prices
            and availability before purchasing.
          </p>
        </>
      )}
    </main>
  );
}