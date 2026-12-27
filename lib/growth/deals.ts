import { validateCachedProducts } from "../products/product-validation";

export type Deal = { id: string; title: string; store: string; price: number; originalPrice: number; discount: number; image: string | null; observedAt: number; query: string };
export type CacheRow = { query: string; response_json: string; created_at: number; expires_at: number };

export function rankDeals(rows: CacheRow[], now = Date.now()): Deal[] {
  const byProduct = new Map<string, Deal>();
  const seen = new Set<string>();
  for (const row of [...rows].sort((a,b)=>b.created_at-a.created_at).slice(0, 30)) {
    if (row.expires_at <= now || row.created_at > now || row.created_at < now - 3600000 || row.query.length > 150) continue;
    let products;
    try { products = validateCachedProducts(JSON.parse(row.response_json)); } catch { continue; }
    for (const p of products || []) {
      const key = JSON.stringify([p.store, p.id]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (p.id.startsWith("serpapi-untrackable-") || p.inStock === false || !p.price || !p.originalPrice || p.originalPrice <= p.price) continue;
      const discount = Math.floor(100 * (p.originalPrice - p.price) / p.originalPrice);
      if (discount < 5 || discount > 95) continue;
      const deal = { id: p.id, title: p.title, store: p.store, price: p.price, originalPrice: p.originalPrice, discount, image: p.image, observedAt: row.created_at, query: p.title.slice(0,150) };
      const previous = byProduct.get(key);
      if (!previous || previous.observedAt < deal.observedAt) byProduct.set(key, deal);
    }
  }
  return [...byProduct.values()].sort((a,b) => b.discount-a.discount || b.observedAt-a.observedAt).slice(0, 12);
}
