export const categories = [
  ["FLOWERS", "Flowers", "Roses, lilies and mixed bouquets", "💐", "#ffe4eb"],
  ["CAKES", "Cakes", "Chocolate truffle, fruit and bento cakes", "🍰", "#ffedda"],
  ["PERSONALISED", "Personalised gifts", "Photo frames, mugs and keepsakes", "📷", "#ece5ff"],
  ["PLANTS", "Plants", "Desk plants and ceramic planters", "🪴", "#def4e7"],
  ["HAMPERS", "Gift hampers", "Tea, snacks and curated gift boxes", "🧺", "#fff3ca"],
  ["CHOCOLATES", "Chocolates", "Pralines, truffles and assorted bars", "🍫", "#f6e4da"],
] as const;

type Category = typeof categories[number][0];
export type Bindings = Partial<Record<"IGP_LINK_HOST" | "IGP_ENABLED" | "IGP_COINS_PER_100" |
  "IGP_CAMPAIGN_ID" | "IGP_CHANNEL_ID" | "CUELINKS_API_KEY" | `IGP_LINK_${Category}`, string>>;

export function rewardRate(env: Bindings) {
  if (!env.CUELINKS_API_KEY?.trim() || !/^[1-9]\d{0,9}$/.test(env.IGP_CAMPAIGN_ID ?? "") ||
      !/^[1-9]\d{0,9}$/.test(env.IGP_CHANNEL_ID ?? "") ||
      !/^(?:[1-9]\d?|1\d{2}|200)$/.test(env.IGP_COINS_PER_100 ?? "")) return 0;
  return Number(env.IGP_COINS_PER_100);
}

// Preserve network-generated URLs, including their exact query encoding.
export function categoryLink(env: Bindings, key: Category) {
  const raw = env[`IGP_LINK_${key}` as const];
  if (env.IGP_ENABLED !== "true" || !raw || !env.IGP_LINK_HOST ||
      !/^https:\/\/[a-z0-9.-]+\//.test(raw) || /[^!-~]|\\/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.hostname !== env.IGP_LINK_HOST || !url.hostname.includes(".") ||
        (url.pathname === "/" && !url.search)) return null;
    if (url.searchParams.has("subid") || url.searchParams.has("aff_sub")) return null;
    if (env.IGP_COINS_PER_100 && (!rewardRate(env) || url.hostname !== "linksredirect.com" ||
        !url.searchParams.get("cid") || !url.searchParams.get("url"))) return null;
    return raw;
  } catch {
    return null;
  }
}

export function trackedLink(raw: string, id: string) {
  // Match LinkKit's field order without re-encoding the nested destination.
  return raw.replace(/([?&]cid=[^&#]+)/, `$1&subid=${encodeURIComponent(id)}`);
}
