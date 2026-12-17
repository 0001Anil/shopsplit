import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShopSplit | Compare before you buy",
  description: "Search once and compare shopping options across Amazon, Flipkart and Myntra.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body>{children}</body></html>;
}