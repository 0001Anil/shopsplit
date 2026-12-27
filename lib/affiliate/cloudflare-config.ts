import { getCloudflareContext } from "@opennextjs/cloudflare";

import { amazonTag } from "./amazon";
import {
  getAffiliateConfig,
  type AffiliateEnvironment
} from "./runtime-config";

import type {
  AffiliateConversionConfig
} from "./converter";

export async function getCloudflareAffiliateConfig():
  Promise<AffiliateConversionConfig> {

  try {
    const { env } = await getCloudflareContext({
      async: true
    });

    const bindings = env as unknown as AffiliateEnvironment;

    return getAffiliateConfig({
      AFFILIATE_AMAZON_ENABLED:
        bindings.AFFILIATE_AMAZON_ENABLED ?? "true",

      AFFILIATE_AMAZON_TAG:
        bindings.AFFILIATE_AMAZON_TAG ?? amazonTag
    });

  } catch {
    return {
      amazonEnabled: false,
      amazonTag: undefined
    };
  }
}
