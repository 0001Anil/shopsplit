
import type { Metadata } from "next";
import "./globals.css";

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
    "mitgo-verification": "92cd9762-6170-449a-814f-831b8ec68195",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
