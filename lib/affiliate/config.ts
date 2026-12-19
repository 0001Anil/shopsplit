export interface AffiliateProgram {
  id: string;
  name: string;
  domains: string[];
  enabled: boolean;
  method: "direct" | "query" | "network";
}

export const AFFILIATE_PROGRAMS: AffiliateProgram[] = [
  {
    id: "amazon",
    name: "Amazon India",
    domains: ["amazon.in"],
    enabled: false,
    method: "query"
  },
  {
    id: "flipkart",
    name: "Flipkart",
    domains: ["flipkart.com"],
    enabled: false,
    method: "query"
  },
  {
    id: "myntra",
    name: "Myntra",
    domains: ["myntra.com"],
    enabled: false,
    method: "network"
  },
  {
    id: "ajio",
    name: "AJIO",
    domains: ["ajio.com"],
    enabled: false,
    method: "network"
  },
  {
    id: "nykaa-fashion",
    name: "Nykaa Fashion",
    domains: ["nykaafashion.com"],
    enabled: false,
    method: "network"
  }
];

export function findAffiliateProgram(
  destination: string
): AffiliateProgram | null {
  try {
    const url = new URL(destination);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }

    const hostname = url.hostname.toLowerCase();

    return AFFILIATE_PROGRAMS.find(program =>
      program.domains.some(domain =>
        hostname === domain ||
        hostname.endsWith(`.${domain}`)
      )
    ) ?? null;

  } catch {
    return null;
  }
}
