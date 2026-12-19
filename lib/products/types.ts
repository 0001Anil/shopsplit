
export type Marketplace = "Amazon" | "Flipkart" | "Myntra";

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
  message?: string;
}
