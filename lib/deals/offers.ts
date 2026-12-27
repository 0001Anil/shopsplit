import { amazonLink, isAmazonIndia } from "../affiliate/amazon";
import { type Category, type Offer } from "./catalog";
type Listing = {
  type?: string;
  title?: string;
  seller?: string;
  currency?: string;
  price?: number;
  old_price?: number;
  price_multiplier?: number;
  product_images?: string[];
  shopping_url?: string;
  product_rating?: { value?: number; votes_count?: number };
  reviews_count?: number;
};
export function selectOffers(category: Category, items: Listing[]): Offer[] {
  const offers = new Map<string, Offer>();
  for (const item of items.slice(0, 150)) {
    if (
      !item ||
      item.type !== "google_shopping_serp" ||
      item.currency !== "INR" ||
      item.price_multiplier > 1
    )
      continue;
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const store = typeof item.seller === "string" ? item.seller.trim() : "";
    const price = item.price;
    if (title.length < 9 || /\.(ae|sa|uk|us|ca|au|sg)$/i.test(store)) continue;
    if (
      !title ||
      !store ||
      !Number.isFinite(price) ||
      price < category.min ||
      price > 1000000 ||
      !category.match.test(title) ||
      /\b(refurbished|renewed|pre-owned|used|spares|replacement|case for|screen protector|per month|emi)\b/i.test(
        title,
      )
    )
      continue;
    if (!Array.isArray(item.product_images)) continue;
    const image = item.product_images.find(
      (i) =>
        typeof i === "string" &&
        /^https:\/\/(?:[a-z0-9-]+\.)*(?:gstatic\.com|googleusercontent\.com)\//i.test(
          i,
        ) &&
        i.length < 4096,
    );
    if (!image) continue;
    const old =
      Number.isFinite(item.old_price) &&
      item.old_price > price &&
      item.old_price <= price * 10
        ? item.old_price
        : null;
    const discount = old ? Math.floor(((old - price) * 100) / old) : 0;
    const rating = Number(item.product_rating?.value);
    const votes = Number(
      item.product_rating?.votes_count ?? item.reviews_count,
    );
    const score =
      Number.isFinite(rating) && rating >= 0 && rating <= 5 && votes > 0
        ? (rating * votes + 4 * 25) / (votes + 25)
        : 0;
    const url = isAmazonIndia(store)
      ? amazonLink(title)
      : typeof item.shopping_url === "string" &&
          /^https:\/\/(www\.)?google\.(co\.in|com)\//i.test(item.shopping_url)
        ? item.shopping_url
        : "/?q=" + encodeURIComponent(title.slice(0, 150));
    const key = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!offers.has(key) || offers.get(key).price > price)
      offers.set(key, {
        title,
        store,
        price,
        old,
        image,
        url,
        discount,
        score,
      });
  }
  const seen = new Set<string>();
  return [...offers.values()]
    .sort(
      (a, b) =>
        b.discount - a.discount || b.score - a.score || a.price - b.price,
    )
    .filter((o) => {
      if (seen.has(o.image)) return false;
      seen.add(o.image);
      return true;
    })
    .slice(0, 4);
}
