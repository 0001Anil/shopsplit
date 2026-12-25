"use client";

import { useState, type FormEvent } from "react";
import {
  compareWithHistory, formatPaise, indiaDate, isPriceDate, parseRupees,
  type DailyPrice,
} from "../../lib/price-tools/calculations";

type Report = { current: number; mrp: number | null; history: ReturnType<typeof compareWithHistory> };

export default function DiscountChecker({ initialPrice }: { initialPrice: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReport(null);
    setError("");
    const form = new FormData(event.currentTarget);
    const current = parseRupees(String(form.get("current")));
    const reference = String(form.get("mrp") ?? "").trim();
    const mrp = parseRupees(reference);
    if (current === null || current <= 0 || (reference && (mrp === null || mrp <= 0))) {
      setError("Enter a positive current price and a positive displayed MRP if you have one.");
      return;
    }
    const today = indiaDate(Date.now());
    const prices: DailyPrice[] = [];
    const rows = String(form.get("prices") ?? "").split(/\r?\n/);
    for (const [index, row] of rows.entries()) {
      if (!row.trim()) continue;
      const parts = row.trim().match(/^(\S+)\s+(.+)$/);
      const paise = parts ? parseRupees(parts[2]) : null;
      if (!parts || !isPriceDate(parts[1]) || parts[1] >= today || paise === null || paise <= 0) {
        setError(`Check line ${index + 1}. Enter a previous date and price in the format YYYY-MM-DD 3299.`);
        return;
      }
      prices.push({ day: parts[1], paise });
    }
    setReport({ current, mrp, history: compareWithHistory(current, prices, today) });
  }

  return (
    <section id="discount" className="price-tools-panel" aria-labelledby="discount-title">
      <h2 id="discount-title">Discount checker</h2>
      <p>Use prices from the same retailer, product variant and purchase conditions. The checker uses the prices you enter.</p>
      <form onSubmit={check} onChange={() => { setReport(null); setError(""); }}>
        <div className="price-tools-fields">
          <label>Today’s listed price (₹)<input name="current" inputMode="decimal" maxLength={24} defaultValue={initialPrice} /></label>
          <label>Displayed MRP (₹, optional)<input name="mrp" inputMode="decimal" maxLength={24} /></label>
        </div>
        <label className="price-tools-history-input">Earlier prices (optional)
          <textarea name="prices" rows={4} maxLength={5000} aria-describedby="history-format" placeholder="YYYY-MM-DD 3299" />
        </label>
        <p id="history-format" className="price-tools-note">Enter one date and price per line. The comparison uses the lowest price from each of at least three distinct days in the past 90 days.</p>
        <button type="submit">Check discount</button>
      </form>
      {error && <p role="alert" className="price-tools-error">{error}</p>}
      <div aria-live="polite">
        {report && <div className="price-tools-result">
          {report.mrp !== null && <p>{report.current < report.mrp
            ? `${formatPaise(report.mrp - report.current)} below displayed MRP (${((1 - report.current / report.mrp) * 100).toFixed(1)}% off).`
            : report.current === report.mrp ? "Today’s price equals the displayed MRP." : "Today’s price exceeds the displayed MRP."}</p>}
          {report.history.difference === undefined ? <p>Insufficient price history. {report.history.daysObserved} of 3 required days are available in the last 90 days.</p> : <>
            <p><strong>{report.history.difference === 0 ? "Matches the historical median" : `${formatPaise(Math.abs(report.history.difference))} ${report.history.difference > 0 ? "below" : "above"} the historical median`}</strong></p>
            <p>Median {formatPaise(report.history.median)} · Previous low {formatPaise(report.history.low)} · {report.history.daysObserved} days with prices</p>
          </>}
        </div>}
      </div>
    </section>
  );
}
