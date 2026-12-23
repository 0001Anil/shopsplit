"use client";

import { useEffect, useState } from "react";

export function usePriceTrackingAvailability() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch("/api/features", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal
        });

        if (!response.ok) return;

        const data: unknown = await response.json();

        if (
          !controller.signal.aborted &&
          data !== null &&
          typeof data === "object" &&
          "priceTracking" in data
        ) {
          setEnabled(data.priceTracking === true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setEnabled(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, []);

  return { enabled, loading };
}