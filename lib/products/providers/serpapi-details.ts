import type {
  ProductDetailsResponse,
  SellerOffer
} from "../types";

interface ShoppingStore {
  name?: string;
  title?: string;
  price?: string;
  extracted_price?: number;
  link?: string;
  logo?: string;
  shipping?: string;
  total_price?: string;
  extracted_total_price?: number;
}

function safeUrl(value?: string): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);

    return url.protocol === "https:" &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function parsePrice(
  value?: number,
  text?: string
): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    text?.includes("\u20B9")
    ? value
    : null;
}

export async function getSerpApiProductDetails(
  token: string,
  apiKey: string
): Promise<ProductDetailsResponse> {
  if (!apiKey || !token) {
    throw new Error("Product details are not configured.");
  }

  const params = new URLSearchParams({
    engine: "google_immersive_product",
    page_token: token,
    api_key: apiKey
  });

  const response = await fetch(
    `https://serpapi.com/search.json?${params}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    }
  );

  if (!response.ok) {
    throw new Error("Product details are temporarily unavailable.");
  }

  const data = await response.json() as {
    error?: string;
    product_results?: {
      title?: string;
      brand?: string;
      images?: (string | { link?: string; thumbnail?: string })[];
      rating?: number;
      reviews?: number;
      stores?: ShoppingStore[];
    };
  };

  if (data.error || !data.product_results) {
    throw new Error("Product details could not be retrieved.");
  }

  const product = data.product_results;
  const sellers: SellerOffer[] = [];

  for (const store of product.stores ?? []) {
    if (!store.name) continue;

    // Exclude Amazon until data permissions are confirmed.
    if (/amazon/i.test(store.name)) continue;

    const url = safeUrl(store.link);

    if (!url) continue;

    sellers.push({
      store: store.name,
      title: store.title || product.title || "Product",
      price: parsePrice(
        store.extracted_price,
        store.price
      ),
      currency: "INR",
      url,
      affiliateUrl: null,
      isAffiliate: false,
      logo: safeUrl(store.logo),
      shipping: store.shipping ?? null,
      totalPrice: parsePrice(
        store.extracted_total_price,
        store.total_price
      ),
      inStock: null
    });
  }

  sellers.sort(
    (a, b) => (a.price ?? Infinity) -
      (b.price ?? Infinity)
  );

  const images = (product.images ?? [])
    .map(image =>
      safeUrl(
        typeof image === "string"
          ? image
          : image.link || image.thumbnail
      )
    )
    .filter((image): image is string => image !== null);

  return {
    success: true,
    title: product.title || "Product details",
    brand: product.brand ?? null,
    images: Array.from(new Set(images)),
    rating: product.rating ?? null,
    reviewCount: product.reviews ?? null,
    sellers,
    message: sellers.length
      ? "Compare listed seller prices. Verify variants and delivery charges before purchasing."
      : "No eligible seller offers are currently available."
  };
}
