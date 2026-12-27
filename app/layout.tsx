
import type { Metadata } from "next";
import localFont from "next/font/local";
import { publisherId } from "../lib/adsense";
import "./globals.css";

const bodyFont = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  weight: "400 800",
  variable: "--font-body",
});

export const metadata: Metadata = {
  icons: {
    icon: {
      url: "/shopsplit-logo.svg",
      type: "image/svg+xml",
    },
  },
  title: "ShopSplit | Compare Prices and Shop Smarter in India",
  description: "Discover products, compare prices across multiple online retailers in India, and make smarter shopping decisions with ShopSplit.",
  other: {
    ...(publisherId ? { "google-adsense-account": `ca-${publisherId}` } : {}),
    "mitgo-verification": "92cd9762-6170-449a-814f-831b8ec68195",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={bodyFont.variable}>
      <body>{children}</body>
    </html>
  );
}
