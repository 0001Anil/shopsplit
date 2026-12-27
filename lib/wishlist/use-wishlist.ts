"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Product } from "../products/types";
import {
  type SavedProduct,
  isSavedProduct,
  wishlistKey,
} from "./types";

async function readResponse(response: Response) {
  const raw: unknown = await response.json();

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid server response.");
  }

  return raw as Record<string, unknown>;
}

export function useWishlist(enabled = true) {
  const [items, setItems] = useState<SavedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const mutationLock = useRef(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!enabled) {
      setItems([]);
      setAuthenticated(false);
      setLoading(false);
      setError("");
      return false;
    }
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/wishlist", {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });

      if (signal?.aborted) return false;

      if (response.status === 401) {
        setAuthenticated(false);
        setItems([]);
        return false;
      }

      const data = await readResponse(response);

      if (signal?.aborted) return false;

      if (
        !response.ok ||
        data.success !== true ||
        !Array.isArray(data.items) ||
        !data.items.every(isSavedProduct)
      ) {
        throw new Error("Unable to load wishlist.");
      }

      setItems(data.items);
      setAuthenticated(true);

      return true;
    } catch {
      if (!signal?.aborted) {
        setItems([]);
        setAuthenticated(false);
        setError("Unable to load wishlist. Please refresh.");
      }

      return false;
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    const controller = new AbortController();

    void refresh(controller.signal);

    return () => controller.abort();
  }, [refresh]);

  function isSaved(product: Product): boolean {
    const key = wishlistKey(product.store, product.id);

    return items.some(
      item => wishlistKey(item.retailer, item.product_id) === key
    );
  }

  async function toggle(product: Product): Promise<string> {
    if (loading || mutationLock.current) {
      return "Please wait.";
    }

    if (!authenticated) {
      return error || "Please log in to use your wishlist.";
    }

    const key = wishlistKey(product.store, product.id);

    const existing = items.find(
      item => wishlistKey(item.retailer, item.product_id) === key
    );

    mutationLock.current = true;
    setBusyKey(key);

    try {
      const response = await fetch("/api/wishlist", {
        method: existing ? "DELETE" : "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          existing
            ? { id: existing.id }
            : {
                productId: product.id,
                retailer: product.store,
                title: product.title,
                price: product.price,
                imageUrl: product.image,
                productUrl: product.url,
              }
        ),
      });

      if (response.status === 401) {
        setAuthenticated(false);
        setItems([]);
        return "Please log in again.";
      }

      const data = await readResponse(response);

      if (!response.ok || data.success !== true) {
        return typeof data.message === "string"
          ? data.message
          : "Unable to update wishlist.";
      }

      const refreshed = await refresh();

      if (!refreshed) {
        return "Wishlist updated. Please refresh to view changes.";
      }

      return existing
        ? "Removed from wishlist."
        : "Saved to wishlist.";
    } catch {
      return "Unable to update wishlist. Please try again.";
    } finally {
      mutationLock.current = false;
      setBusyKey(null);
    }
  }

  return {
    items,
    loading,
    authenticated,
    error,
    busyKey,
    isSaved,
    toggle,
    refresh,
  };
}
