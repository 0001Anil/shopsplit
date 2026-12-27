export type TrackingReturn = { query: string; id: string; store: string };

const key = "shopsplit:tracking-return";

export function rememberTracking({ query, id, store }: TrackingReturn) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      query, id, store, expires: Date.now() + 15 * 60_000
    }));
  } catch {
    // Login should still work when browser storage is disabled.
  }
}

export function takeTrackingReturn(): TrackingReturn | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const value = JSON.parse(raw);
    if (typeof value?.expires === "number" && value.expires > Date.now() &&
        typeof value.query === "string" && value.query.trim().length >= 2 &&
        value.query.length <= 150 && typeof value.id === "string" &&
        typeof value.store === "string") return value;
  } catch {
    // Ignore unavailable or malformed storage.
  }
  return null;
}
