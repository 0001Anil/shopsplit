import { findAffiliateProgram } from "./config";
import { validateDestination } from "./resolver";

export interface AffiliateConversionConfig {
  amazonEnabled: boolean;
  amazonTag?: string;
}

export interface AffiliateConversionResult {
  url: string;
  affiliateUrl: string | null;
  isAffiliate: boolean;
  programId: string | null;
}

export function convertAffiliateLink(
  destination: string,
  config: AffiliateConversionConfig,
  lookupProgram: typeof findAffiliateProgram = findAffiliateProgram
): AffiliateConversionResult | null {
  const validUrl = validateDestination(destination);

  if (!validUrl) return null;

  const program = lookupProgram(validUrl);

  const result: AffiliateConversionResult = {
    url: validUrl,
    affiliateUrl: null,
    isAffiliate: false,
    programId: program?.id ?? null
  };

  if (!program || !program.enabled) {
    return result;
  }

  if (
    program.id === "amazon" &&
    config.amazonEnabled &&
    config.amazonTag
  ) {
    const tag = config.amazonTag.trim();

    if (!/^[a-zA-Z0-9-]{1,100}$/.test(tag)) {
      return result;
    }

    const url = new URL(validUrl);

    if (
      url.hostname !== "www.amazon.in" &&
      url.hostname !== "amazon.in"
    ) {
      return result;
    }

    const search = url.pathname === "/s" && !!url.searchParams.get("k")?.trim();
    if (!search && url.pathname !== "/" && !/^\/(?:dp|gp\/product)\/[A-Z0-9]{10}(?:\/|$)/i.test(url.pathname)) {
      return result;
    }

    if (url.searchParams.has("tag")) {
      return result;
    }

    url.searchParams.set("tag", tag);

    return {
      ...result,
      affiliateUrl: url.href,
      isAffiliate: true
    };
  }

  return result;
}
