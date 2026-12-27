"use client";
import { useState } from "react";
import { getFallbackLinks } from "../../lib/products/fallback";
import { amazonDisclosure } from "../../lib/affiliate/amazon";
export default function StoreCompare() {
  const [term, set] = useState("Samsung Galaxy M06 5G 4GB 128GB");
  return (
    <section>
      <h2>Open both stores</h2>
      <label>
        Exact model and storage
        <input
          style={{
            display: "block",
            width: "100%",
            padding: 12,
            marginBlock: 12,
          }}
          maxLength={150}
          value={term}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p>
        Check both carts for current prices and delivery. {amazonDisclosure}
      </p>
      {term.trim() &&
        getFallbackLinks(term)
          .slice(0, 2)
          .map((link) => (
            <a
              key={link.store}
              className="action"
              style={{ marginRight: 12 }}
              href={link.url}
              target="_blank"
              rel={link.store === "Amazon" ? "sponsored noopener noreferrer" : "noopener noreferrer"}
            >
              {link.store} ↗
            </a>
          ))}
    </section>
  );
}
