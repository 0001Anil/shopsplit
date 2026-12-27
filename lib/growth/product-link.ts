export type ProductLink = { retailer: string; query: string; productId: string };

// Parse only explicit Indian retailer product URLs. No network requests or redirects.
export function parseProductLink(value: string): ProductLink | null {
  if (value.length > 2048 || /[\x00-\x1f\x7f]/.test(value)) return null;
  let url: URL;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let parts: string[];
  try { parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return null; }
  let retailer = "", id = "", slug = "";
  if (host === "amazon.in") {
    const pos = parts.findIndex(p => p === "dp" || p === "product");
    if (pos < 0 || !/^[A-Z0-9]{10}$/i.test(parts[pos + 1] || "")) return null;
    retailer = "Amazon"; id = parts[pos + 1].toUpperCase();
    if (pos > 0 && parts[pos - 1] !== "gp") slug = parts[pos - 1];
  } else if (host === "flipkart.com") {
    const pos = parts.indexOf("p");
    if (pos < 0 || !/^itm[a-z0-9]+$/i.test(parts[pos + 1] || "")) return null;
    retailer = "Flipkart"; id = url.searchParams.get("pid") || parts[pos + 1];
    if (!/^[a-z0-9]{3,64}$/i.test(id)) return null;
    slug = parts[pos - 1] || "";
  } else if (host === "myntra.com") {
    const pos = parts.indexOf("buy");
    if (pos < 2 || !/^\d{4,15}$/.test(parts[pos - 1])) return null;
    retailer = "Myntra"; id = parts[pos - 1]; slug = parts[pos - 2] || "";
  } else return null;
  const query = slug.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
  return { retailer, productId: id, query: /^[\p{L}\p{N}][\p{L}\p{N}\s.,+()&'/-]*$/u.test(query) && query.length >= 3 ? query : "" };
}
