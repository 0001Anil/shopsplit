"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import "./product-comparison.css";
import type {
  Product,
  ProductDetailsResponse
} from "../../lib/products/types";

interface Props {
  product: Product;
  details: ProductDetailsResponse | null;
  loading: boolean;
  error: string;
  onClose: () => void;
  onRetry: () => void;
}

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0,
});

function money(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) {
    return "Check price";
  }

  return priceFormatter.format(value);
}

function safeUrl(value?: string | null) {
  try {
    const url = new URL(value || "");

    return url.protocol === "https:" &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export default function ProductComparison({
  product,
  details,
  loading,
  error,
  onClose,
  onRetry
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;

    if (element && !element.open) {
      element.showModal();
    }

    return () => {
      if (element?.open) element.close();
    };
  }, []);

  const sellers = [...(details?.sellers ?? [])]
    .sort((a, b) =>
      (a.price ?? Infinity) -
      (b.price ?? Infinity)
    );

  const prices = sellers
    .map(seller => seller.price)
    .filter((price): price is number =>
      typeof price === "number" &&
      Number.isFinite(price)
    );

  const lowest = prices.length
    ? Math.min(...prices)
    : null;

  const highest = prices.length
    ? Math.max(...prices)
    : null;

  const difference =
    lowest !== null && highest !== null
      ? highest - lowest
      : null;

  const image = safeUrl(
    details?.images?.[0] || product.image
  );

  return (
    <dialog
      ref={dialog}
      className="comparison-dialog"
      aria-labelledby="comparison-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="comparison-content">

        <div className="comparison-top">
          <span>ShopSplit Price Comparison</span>

          <button
            type="button"
            className="comparison-close"
            aria-label="Close comparison"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <div className="comparison-product">
          {image && (
            <img
              src={image}
              alt={product.title}
              referrerPolicy="no-referrer"
              onError={event => {
                event.currentTarget.style.display = "none";
              }}
            />
          )}

          <div>
            <h2 id="comparison-title">
              {details?.title || product.title}
            </h2>

            {(details?.brand || product.brand) && (
              <p>{details?.brand || product.brand}</p>
            )}

            {(details?.rating ?? product.rating) != null && (
              <p>
                &#9733; {details?.rating ?? product.rating}
              </p>
            )}

            {lowest !== null && (
              <div className="comparison-lowest">
                <small>Lowest listed price</small>
                <strong>{money(lowest)}</strong>
              </div>
            )}
          </div>
        </div>

        {loading && (
          <div
            className="comparison-status"
            role="status"
          >
            Finding available seller offers...
          </div>
        )}

        {!loading && error && (
          <div className="comparison-status" role="alert">
            <p>{error}</p>

            <button type="button" onClick={onRetry}>
              Try again
            </button>
          </div>
        )}

        {!loading && !error && details && (
          <>
            <h3>
              Compare {sellers.length} seller offers
            </h3>

            <p className="comparison-message">
              {details.message}
            </p>

            <div className="seller-coverage-note">
              <strong>About these results</strong>
              <p>
                Showing seller offers available from our shopping
                data provider. Other retailers may also stock
                this product. Seller coverage, prices and
                availability may change between searches.
              </p>
              <p>
                Domain matching does not guarantee website
                safety or product authenticity.
              </p>
            </div>

            <p className="affiliate-disclosure">
              As an Amazon Associate I earn from qualifying purchases.{" "}
              ShopSplit may earn a commission from qualifying
              purchases through eligible affiliate links.
              Seller offers are ranked by listed price,
              not commission rates.
            </p>

            <div className="comparison-sellers">
              {sellers.map((seller, index) => {
                const url = safeUrl(
                  seller.isAffiliate
                    ? seller.affiliateUrl || seller.url
                    : seller.url
                );

                return (
                  <div
                    className="comparison-seller"
                    key={`${seller.store}-${index}`}
                  >
                    <div>
                      <strong>{seller.store}</strong>

                      {seller.retailerStatus === "domain_matched" ? (
                        <small className="retailer-domain-status retailer-domain-matched">
                          Domain matched
                        </small>
                      ) : (
                        <small className="retailer-domain-status retailer-domain-unverified">
                          Unverified retailer - check website before purchasing
                        </small>
                      )}

                      {lowest !== null &&
                        seller.price === lowest && (
                          <span className="comparison-best">
                            Lowest listed price
                          </span>
                        )}

                      <small>
                        Reported delivery estimate: {seller.shipping || "Not available"}
                      </small>

                      {seller.totalPrice != null && (
                        <small>
                          Reported estimated total: {money(seller.totalPrice)}
                        </small>
                      )}
                      {typeof seller.price === "number" && seller.price > 0 && seller.price <= 100_000_000 && (
                        <Link className="comparison-effective-link" href={{
                          pathname: "/price-tools",
                          query: { price: seller.price.toFixed(2), seller: seller.store },
                        }} prefetch={false}>Calculate effective price</Link>
                      )}
                    </div>

                    <strong>{money(seller.price)}</strong>

                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                      >
                        {seller.isAffiliate ? "Visit store (affiliate)" : "Visit store"} &rarr;
                      </a>
                    )}
                  </div>
                );
              })}
            </div>

            {!sellers.length && (
              <p>No seller offers are currently available.</p>
            )}

            {difference !== null && difference > 0 && (
              <div className="comparison-savings">
                <span>Potential listed-price difference</span>
                <strong>{money(difference)}</strong>
              </div>
            )}
          </>
        )}

        <p className="comparison-disclaimer">
          Prices and availability may change. Verify
          product size, colour, variant and delivery
          charges on the retailer website. Delivery estimates are unverified and may vary by PIN code, membership and retailer offers. Seller ranking excludes delivery charges.
        </p>

      </div>
    </dialog>
  );
}
