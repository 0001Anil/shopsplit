import { validateDestination } from "./resolver";

const RETAILER_DOMAINS: Record<string, string[]> = {
  amazon: ["amazon.in"],
  flipkart: ["flipkart.com"],
  myntra: ["myntra.com"],
  ajio: ["ajio.com"],
  nykaafashion: ["nykaafashion.com"],
  nykaa: ["nykaa.com"],
  neemans: ["neemans.com"],
  puma: ["puma.com"],
  adidas: ["adidas.co.in", "adidas.com"],
  nike: ["nike.com"],
  tatacliq: ["tatacliq.com"],
  meesho: ["meesho.com"],
  snapdeal: ["snapdeal.com"],
  firstcry: ["firstcry.com"],
  croma: ["croma.com"],
  reliancedigital: ["reliancedigital.in"],
  decathlon: ["decathlon.in"],
  shoppersstop: ["shoppersstop.com"]
};

const RETAILER_ALIASES: Record<string, string> = {
  amazonindia: "amazon",
  amazonin: "amazon",
  flipkartcom: "flipkart",
  myntracom: "myntra",
  ajiocom: "ajio",
  nykaafashioncom: "nykaafashion",
  pumaindia: "puma",
  nikeindia: "nike",
  adidasindia: "adidas"
};

export type RetailerStatus =
  | "domain_matched"
  | "unverified"
  | "mismatch"
  | "invalid";

export function verifyRetailerDestination(
  store: string,
  destination: string
): RetailerStatus {
  const validUrl = validateDestination(destination);

  if (!validUrl) return "invalid";

  const hostname = new URL(validUrl).hostname.toLowerCase();

  const normalised = store
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  const retailer = RETAILER_ALIASES[normalised] || normalised;

  const domains = RETAILER_DOMAINS[retailer];

  if (!Array.isArray(domains)) {
    return "unverified";
  }

  const matches = domains.some(domain =>
    hostname === domain ||
    hostname.endsWith(`.${domain}`)
  );

  return matches ? "domain_matched" : "mismatch";
}
