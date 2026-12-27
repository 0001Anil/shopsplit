import { cleanText, validPrice } from "../../price-tracking/validation";

export function normalizeSerper(data: unknown) {
  if (!data || typeof data !== "object" || !("shopping" in data) ||
      !Array.isArray(data.shopping)) throw new Error("Invalid Serper shopping response");

  const rows = [];
  for (const item of data.shopping.slice(0, 100)) {
    if (!item || typeof item.productId !== "string" ||
        !/^[\w-]{1,200}$/.test(item.productId) || typeof item.price !== "string") continue;
    const match = /^(?:\u20B9|INR)\s*(\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/i.exec(item.price.trim());
    if (!match) continue;
    const price = Number(match[1].replaceAll(",", "") + "." + (match[2] ?? "0"));

    const title = cleanText(item.title, 1000);
    const store = cleanText(item.source, 200);
    if (!title || !store || /amazon/i.test(store) || !validPrice(price)) continue;
    rows.push({ id: "serper-" + item.productId, title, store, price });
  }
  return rows;
}

export async function searchSerper(query: string, key: string) {
  const response = await fetch("https://google.serper.dev/shopping", {
    method: "POST", redirect: "error", cache: "no-store",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, gl: "in", hl: "en" }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("Serper shopping HTTP " + response.status);
  return normalizeSerper(await response.json());
}
