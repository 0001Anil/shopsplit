import { findAffiliateProgram } from "./config";

export interface ResolvedAffiliateLink {
  url: string | null;
  affiliateUrl: string | null;
  isAffiliate: boolean;
  programId: string | null;
}

export function validateDestination(
  destination: string
): string | null {
  if (
    typeof destination !== "string" ||
    !destination.trim() ||
    destination.length > 16000
  ) {
    return null;
  }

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

    if (
      !hostname.includes(".") ||
      hostname.endsWith(".") ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      /^\d+\.\d+\.\d+\.\d+$/.test(hostname) ||
      hostname.includes(":")
    ) {
      return null;
    }

    return url.href;

  } catch {
    return null;
  }
}

export function resolveAffiliateLink(
  destination: string
): ResolvedAffiliateLink {
  const url = validateDestination(destination);

  if (!url) {
    return {
      url: null,
      affiliateUrl: null,
      isAffiliate: false,
      programId: null
    };
  }

  const program = findAffiliateProgram(url);

  // Affiliate conversion remains disabled until
  // programme permissions and methods are verified.

  return {
    url,
    affiliateUrl: null,
    isAffiliate: false,
    programId: program?.id ?? null
  };
}
