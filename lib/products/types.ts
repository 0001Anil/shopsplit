
export type Marketplace = string;

export interface Product {
  id: string;
  store: Marketplace;
  title: string;
  price: number | null;
  originalPrice: number | null;
  currency: "INR";
  rating: number | null;
  reviewCount: number | null;
  image: string | null;
  url: string;
  brand: string | null;
  category: string | null;
  inStock: boolean | null;
  lastUpdated: string | null;

  // Extended shopping data
  immersiveToken?: string;
  affiliateUrl?: string | null;
  isAffiliate?: boolean;
  priceText?: string;
  shipping?: string | null;
  offers?: string[];
}

export interface SellerOffer {
  retailerStatus?: "domain_matched" | "unverified";
  store: Marketplace;
  title: string;
  price: number | null;
  currency: "INR";
  url: string;
  affiliateUrl?: string | null;
  isAffiliate?: boolean;
  logo?: string | null;
  shipping?: string | null;
  totalPrice?: number | null;
  inStock?: boolean | null;
  offers?: string[];
}

export interface MarketplaceResult {
  store: Marketplace;
  status: "success" | "unavailable" | "error";
  products: Product[];
  message?: string;
}

export interface SearchResponse {
  success: boolean;
  query: string;
  mode: "live" | "demo" | "links";
  results: MarketplaceResult[];
  products?: Product[];
  message?: string;
}

export interface ProductDetailsResponse {
  success: boolean;
  title: string;
  brand?: string | null;
  images: string[];
  rating: number | null;
  reviewCount: number | null;
  sellers: SellerOffer[];
  message?: string;
}
