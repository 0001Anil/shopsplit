"use client";
import { useState } from "react";
import { calculators, calculate } from "../../../lib/price-tools/toolkit";
import { RangeField } from "../../price-tools/RangeField";

export default function Calculator({ slug }: { slug: string }) {
  const tool = calculators[slug];
  const [values, set] = useState(tool.example.map(String));
  const [first, ...rest] = calculate(tool, values).split(" · ");
  return (
    <section className="price-tools-panel tool-layout">
      <div className="price-tools-fields">
        {tool.labels.map((label, i) => {
          const limit = label.includes("%")
            ? 100
            : label === "Months"
              ? 600
              : label === "Days"
                ? 365
                : label === "Hours per day"
                  ? 24
                  : Math.max(10, tool.example[i] * 5);
          return (
            <RangeField
              key={label}
              label={label}
              value={values[i]}
              limit={limit}
              change={(value) =>
                set((old) => old.map((v, j) => (i === j ? value : v)))
              }
            />
          );
        })}
      </div>
      <aside className="tool-answer">
        <small>YOUR ESTIMATE</small>
        <output aria-live="polite">
          <strong>{first}</strong>
          {rest.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </output>
        <button type="button" onClick={() => set(tool.example.map(String))}>
          Reset example
        </button>
      </aside>
    </section>
  );
}
