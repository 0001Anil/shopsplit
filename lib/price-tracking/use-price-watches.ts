"use client";

import { useState, useEffect, useCallback } from "react";
import type { Product } from "../products/types";

type PriceWatch = {
  id: string;
  product_id: string;
  retailer: string;
  target_price: number;
  active: number;
};

function isPriceWatch(value: unknown): value is PriceWatch {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.product_id === "string" &&
    typeof item.retailer === "string" &&
    typeof item.target_price === "number" &&
    Number.isFinite(item.target_price) &&
    item.target_price > 0 &&
    (item.active === 0 || item.active === 1)
  );
}

export function usePriceWatches(enabled = true) {
  const [items, setItems] = useState<PriceWatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!enabled) {
      setItems([]);
      setAuthenticated(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/price-tracking", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal
      });

      if (signal?.aborted) return;

      if (response.status === 401) {
        setItems([]);
        setAuthenticated(false);
        return;
      }

      const raw: unknown = await response.json();

      if (signal?.aborted) return;

      if (
        !response.ok ||
        typeof raw !== "object" ||
        raw === null ||
        Array.isArray(raw)
      ) {
        throw new Error("Invalid response.");
      }

      const data = raw as Record<string, unknown>;

      if (
        data.success !== true ||
        !Array.isArray(data.items) ||
        !data.items.every(isPriceWatch)
      ) {
        throw new Error("Invalid watch data.");
      }

      setItems(data.items);
      setAuthenticated(true);

    } catch {
      if (signal?.aborted) return;

      setItems([]);
      setAuthenticated(false);
      setError("Unable to load price tracking status.");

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

  function getWatch(product: Product) {
    return items.find(
      item =>
        item.product_id === product.id &&
        item.retailer === product.store
    ) ?? null;
  }

  function isTracked(product: Product): boolean {
    return getWatch(product) !== null;
  }

  return {
    items,
    loading,
    authenticated,
    error,
    refresh,
    getWatch,
    isTracked
  };
}