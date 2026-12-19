import type {
  AffiliateConversionConfig
} from "./converter";

export interface AffiliateEnvironment {
  AFFILIATE_AMAZON_ENABLED?: string;
  AFFILIATE_AMAZON_TAG?: string;
}

export function getAffiliateConfig(
  env: AffiliateEnvironment
): AffiliateConversionConfig {

  const amazonTag =
    typeof env.AFFILIATE_AMAZON_TAG === "string"
      ? env.AFFILIATE_AMAZON_TAG.trim()
      : "";

  const validTag =
    /^[a-zA-Z0-9-]{1,100}$/.test(amazonTag);

  const amazonEnabled =
    env.AFFILIATE_AMAZON_ENABLED === "true" &&
    validTag;

  return {
    amazonEnabled,
    amazonTag: validTag ? amazonTag : undefined
  };
}
