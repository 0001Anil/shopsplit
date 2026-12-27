import type { MetadataRoute } from "next";
import { calculators } from "../lib/price-tools/toolkit";
import { catalog } from "../lib/products/catalog";
import { paths } from "../lib/products/guides";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/about",
    "/price-tools",
    "/privacy",
    "/terms",
    ...paths.map((path) => "/" + path),
    ...catalog.flatMap((m) => [
      "/products/" + m.slug,
      "/price-history/" + m.slug,
    ]),
    ...Object.keys(calculators).map((key) => "/tools/" + key),
  ].map((path) => ({ url: new URL(path, "https://shopsplit.in").href }));
}
