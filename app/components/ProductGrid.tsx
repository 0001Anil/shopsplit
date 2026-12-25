"use client";

import TrackPriceButton from "./TrackPriceButton";
import { usePriceTrackingAvailability } from "../../lib/price-tracking/use-availability";
import { usePriceWatches } from "../../lib/price-tracking/use-price-watches";
import WishlistButton from "./WishlistButton";
import { useWishlist } from "../../lib/wishlist/use-wishlist";
import { wishlistKey } from "../../lib/wishlist/types";

import { useState, useRef, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import type {
  Product,
  ProductDetailsResponse
} from "../../lib/products/types";

const ProductComparison = dynamic(() => import("./ProductComparison"));

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2,
});

interface ProductGridProps {
  products: Product[];
  query: string;
  message?: string;
}

function safeUrl(value?: string | null): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export default function ProductGrid({
  products,
  query,
  message
}: ProductGridProps) {
  const [visibleCount, setVisibleCount] = useState(5);
  const [sort, setSort] = useState("relevance");
  const [retailer, setRetailer] = useState("all");

  const [selectedProduct, setSelectedProduct] =
    useState<Product | null>(null);

  const [details, setDetails] =
    useState<ProductDetailsResponse | null>(null);

  const [comparisonLoading, setComparisonLoading] =
    useState(false);

  const [comparisonError, setComparisonError] =
    useState("");

  const comparisonRequest =
    useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      comparisonRequest.current?.abort();
    };
  }, []);

  async function openComparison(product: Product) {
    if (!product.immersiveToken) return;

    comparisonRequest.current?.abort();

    const controller = new AbortController();
    comparisonRequest.current = controller;

    setSelectedProduct(product);
    setDetails(null);
    setComparisonError("");
    setComparisonLoading(true);

    try {
      const response = await fetch("/api/product-details", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          token: product.immersiveToken,
          query
        }),
        signal: controller.signal
      });

      const data =
        await response.json() as ProductDetailsResponse;

      if (
        controller.signal.aborted ||
        comparisonRequest.current !== controller
      ) return;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to retrieve seller offers."
        );
      }

      setDetails(data);

    } catch (error) {
      if (
        controller.signal.aborted ||
        comparisonRequest.current !== controller
      ) return;

      setComparisonError(
        error instanceof Error
          ? error.message
          : "Product comparison is unavailable."
      );

    } finally {
      if (
        !controller.signal.aborted &&
        comparisonRequest.current === controller
      ) {
        setComparisonLoading(false);
      }
    }
  }

  function closeComparison() {
    comparisonRequest.current?.abort();
    comparisonRequest.current = null;

    setSelectedProduct(null);
    setDetails(null);
    setComparisonError("");
    setComparisonLoading(false);
  }

  const wishlist = useWishlist();
  const priceTracking = usePriceTrackingAvailability();
  const priceWatches = usePriceWatches(priceTracking.enabled);

  const retailers = useMemo(() => Array.from(new Set(products.map(product => product.store))).sort(), [products]);
  const sorted = useMemo(() => {
    const filtered = retailer === "all" ? products : products.filter(product => product.store === retailer);
    if (sort === "low") return [...filtered].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (sort === "high") return [...filtered].sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    return filtered;
  }, [products, retailer, sort]);

  const visibleProducts = sorted.slice(0, visibleCount);

  return (
    <section className="live-products">
      <div className="product-results-heading">
        <div>
          <p className="eyebrow">DISCOVER AND COMPARE</p>
          <h2>Results for &quot;{query}&quot;</h2>
          <p className="product-result-count">
            {products.length} products across {retailers.length} retailers
          </p>
        </div>

        <div className="product-controls">
          <select
            aria-label="Filter by retailer"
            value={retailer}
            onChange={event => {
              setRetailer(event.target.value);
              setVisibleCount(5);
            }}
          >
            <option value="all">All retailers</option>
            {retailers.map(store => (
              <option key={store} value={store}>
                {store}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort products"
            value={sort}
            onChange={event => {
              setSort(event.target.value);
              setVisibleCount(5);
            }}
          >
            <option value="relevance">Relevance</option>
            <option value="low">Price: Low to High</option>
            <option value="high">Price: High to Low</option>
          </select>
        </div>
      </div>

      {message && (
        <p className="product-data-message">{message}</p>
      )}

      <div className="live-product-grid">
        {visibleProducts.map((product, index) => {
          const image = safeUrl(product.image);
          const destination = safeUrl(product.url);

          return (
            <article
              className="live-product-card"
              key={`${product.store}-${product.id}-${index}`}
            >
              {priceTracking.enabled && (<TrackPriceButton
                product={product}
                query={query}
                tracked={priceWatches.isTracked(product)}
                statusLoading={priceWatches.loading}
                paused={priceWatches.getWatch(product)?.active === 0}
                onTracked={() => priceWatches.refresh()}
              />)}
              <WishlistButton
                product={product}
                saved={wishlist.isSaved(product)}
                loading={wishlist.loading}
                busy={
                  wishlist.busyKey ===
                  wishlistKey(product.store, product.id)
                }
                disabled={wishlist.busyKey !== null}
                onToggle={wishlist.toggle}
              />
              <div className="live-product-image">
                <span className="product-image-placeholder">
                  Image unavailable
                </span>

                {image && (
                  <img
                    src={image}
                    alt={product.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={event => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                )}
              </div>

              <div className="live-product-body">
                <span className="product-retailer">
                  {product.store}
                </span>

                <h3>{product.title}</h3>

                <div className="product-price">
                  {product.price !== null
                    ? priceFormatter.format(product.price)
                    : "Check price"}
                </div>

                <div className="product-rating">
                  {product.rating !== null
                    ? `\u2605 ${product.rating}`
                    : "Not yet rated"}

                  {product.reviewCount !== null &&
                    ` (${product.reviewCount.toLocaleString("en-IN")})`}
                </div>

                {product.immersiveToken ? (
                  <button
                    type="button"
                    className="product-view-button product-compare-button"
                    onClick={() => openComparison(product)}
                  >
                    Compare prices &rarr;
                  </button>
                ) : destination ? (
                  <a
                    className="product-view-button"
                    href={destination}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View product &rarr;
                  </a>
                ) : (
                  <span className="product-view-button disabled">
                    Link unavailable
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className="product-load-more">
        {visibleCount < sorted.length && (
          <button
            type="button"
            onClick={() => setVisibleCount(count => count + 5)}
          >
            Load More Products
          </button>
        )}

        <p>
          Showing {visibleProducts.length} of {sorted.length} products
        </p>
      </div>

      <p className="product-data-message">
        Prices and availability may change.
        Confirm details before purchasing.
      </p>
      {selectedProduct && (
        <ProductComparison
          product={selectedProduct}
          details={details}
          loading={comparisonLoading}
          error={comparisonError}
          onClose={closeComparison}
          onRetry={() => openComparison(selectedProduct)}
        />
      )}
    </section>
  );
}
