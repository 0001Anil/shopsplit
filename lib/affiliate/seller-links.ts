import type {
  SellerOffer,
  ProductDetailsResponse
} from "../products/types";

import {
  convertAffiliateLink,
  type AffiliateConversionConfig
} from "./converter";

import {
  verifyRetailerDestination
} from "./retailer-verification";

const DISABLED_CONFIG: AffiliateConversionConfig = {
  amazonEnabled: false
};

export function resolveSellerOffers(
  sellers: SellerOffer[],
  config: AffiliateConversionConfig = DISABLED_CONFIG
): SellerOffer[] {

  const resolved: SellerOffer[] = [];

  for (const seller of sellers) {

    const link = convertAffiliateLink(
      seller.url,
      config
    );

    if (!link) continue;

    const status = verifyRetailerDestination(
      seller.store,
      link.url
    );

    if (
      status === "invalid" ||
      status === "mismatch"
    ) {
      continue;
    }

    const isAffiliate =
      status === "domain_matched" &&
      link.isAffiliate &&
      link.affiliateUrl !== null;

    resolved.push({
      ...seller,
      url: link.url,
      affiliateUrl: isAffiliate
        ? link.affiliateUrl
        : null,
      isAffiliate,
      retailerStatus: status
    });
  }

  return resolved;
}

export function resolveProductDetailsLinks(
  details: ProductDetailsResponse,
  config: AffiliateConversionConfig = DISABLED_CONFIG
): ProductDetailsResponse {

  return {
    ...details,
    sellers: resolveSellerOffers(
      details.sellers,
      config
    )
  };
}
