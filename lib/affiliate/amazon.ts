import { convertAffiliateLink } from "./converter";

export const amazonTag = "shopsplit-21";
export const amazonDisclosure =
  "As an Amazon Associate I earn from qualifying purchases.";

export function isAmazonIndia(store: string) {
  return /^(?:www\.)?amazon(?:\.in| india| india private limited)?$/i.test(
    store.trim(),
  );
}

// Rebuild destinations instead of forwarding provider redirects or tracking parameters.
export function amazonDestination(term: string, ...links: unknown[]) {
  for (const link of links) {
    if (typeof link !== "string") continue;
    try {
      const url = new URL(link);
      if (
        url.protocol !== "https:" ||
        url.port ||
        url.username ||
        url.password ||
        !/^(?:www\.|m\.)?amazon\.in$/.test(url.hostname)
      )
        continue;
      const asin = url.pathname.match(
        /^\/(?:[^/]+\/)?(?:dp|gp\/product)\/([a-z0-9]{10})(?:\/|$)/i,
      )?.[1];
      if (asin) return "https://www.amazon.in/dp/" + asin.toUpperCase();
    } catch {
      continue;
    }
  }
  const query = term.trim().slice(0, 150);
  return query
    ? "https://www.amazon.in/s?k=" + encodeURIComponent(query)
    : "https://www.amazon.in/";
}

export function amazonLink(term: string, ...links: unknown[]) {
  const url = amazonDestination(term, ...links);
  return (
    convertAffiliateLink(url, { amazonEnabled: true, amazonTag })
      ?.affiliateUrl ?? url
  );
}
