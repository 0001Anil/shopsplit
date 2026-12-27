"use client";
import { useState } from "react";

type Props = {
  label: string;
  value: string;
  change: (v: string) => void;
  name?: string;
  limit?: number;
};
export function RangeField({
  label,
  value,
  change,
  name,
  limit = 100000,
}: Props) {
  const amount = Number(value.replaceAll(",", ""));
  const valid = Number.isFinite(amount) && amount >= 0;
  const fixed =
    label.includes("%") || label === "Months" || label === "Hours per day";
  const max = fixed
    ? limit
    : Math.max(limit, valid ? Math.ceil(amount / limit) * limit : 0);
  const min = label === "Months" || label === "Days" ? 1 : 0;
  const money = label.includes("₹");
  const display = (n: number) =>
    (money ? "₹" : "") +
    n.toLocaleString("en-IN") +
    (label.includes("%") ? "%" : "");
  const position = valid ? Math.max(min, Math.min(max, amount)) : min;
  return (
    <div className="range-field">
      <label>
        {label}
        <input
          name={name}
          inputMode="decimal"
          maxLength={24}
          value={value}
          placeholder="0"
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <input
        type="range"
        aria-label={label + " slider"}
        aria-valuetext={display(position)}
        min={min}
        max={max}
        step={
          fixed && label.includes("%") ? 0.25 : limit <= 50 && !fixed ? 0.1 : 1
        }
        value={position}
        onChange={(e) => change(e.target.value)}
      />
      <div>
        <small>{display(min)}</small>
        <small>{display(max)}</small>
      </div>
    </div>
  );
}
export function PriceField({
  label,
  name,
  initial = "",
}: {
  label: string;
  name: string;
  initial?: string;
}) {
  const [value, change] = useState(initial);
  return <RangeField label={label} name={name} value={value} change={change} />;
}
