"use client";

import { useRef, useState, type FormEvent } from "react";
import { PriceField } from "./RangeField";
import {
  calculateCheckoutOptions, formatPaise, parsePercent, parseRupees,
  type CheckoutOption, type Discount,
} from "../../lib/price-tools/calculations";

const optionNames = {
  none: "No offers",
  coupon: "Coupon only",
  bank: "Bank offer only",
  combined: "Coupon + bank offer",
};

type Scenario = { id: number; name: string; price: string };
type Result = CheckoutOption & { seller: string; key: string };

function AmountField({ name, label, initial = "" }: { name: string; label: string; initial?: string }) {
  if(name.endsWith("-price")) return <PriceField name={name} label={label} initial={initial}/>;
  return <label>{label}<input name={name} inputMode="decimal" maxLength={24} defaultValue={initial} /></label>;
}

function OfferFields({ prefix, bank }: { prefix: string; bank: boolean }) {
  return (
    <details>
      <summary>{bank ? "Bank offer" : "Coupon"}</summary>
      <div className="price-tools-fields">
        <label>Discount type
          <select name={`${prefix}-kind`} defaultValue="fixed">
            <option value="fixed">Flat amount (₹)</option>
            <option value="percent">Percentage (%)</option>
          </select>
        </label>
        <AmountField name={`${prefix}-value`} label="Discount value" />
        <AmountField name={`${prefix}-min`} label="Minimum spend (₹)" />
        <AmountField name={`${prefix}-cap`} label="Maximum discount (₹)" />
        {bank && <label>Bank offer type
          <select name={`${prefix}-delivery`} defaultValue="instant">
            <option value="instant">Instant discount</option>
            <option value="cashback">Cashback after purchase</option>
          </select>
        </label>}
      </div>
    </details>
  );
}

export default function CheckoutCalculator({ initialPrice, seller }: { initialPrice: string; seller: string }) {
  const [scenarios, setScenarios] = useState<Scenario[]>([{ id: 1, name: seller, price: initialPrice }]);
  const [results, setResults] = useState<Result[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const nextId = useRef(2);

  function clearResults() {
    setResults([]);
    setNotice("");
    setError("");
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResults();
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "").trim();
    const optionalAmount = (key: string) => parseRupees(read(key) || "0");
    const notes: string[] = [];

    function readOffer(prefix: string, label: string): Discount | null {
      const kind = read(`${prefix}-kind`) === "percent" ? "percent" : "fixed";
      const entered = read(`${prefix}-value`);
      const minimum = optionalAmount(`${prefix}-min`);
      const capText = read(`${prefix}-cap`);
      if (!entered && !read(`${prefix}-min`) && !capText) return null;
      const value = kind === "percent" ? parsePercent(entered) : parseRupees(entered);
      const cap = capText ? parseRupees(capText) : null;
      if (value === null || value <= 0 || minimum === null || (capText && (cap === null || cap <= 0))) {
        throw new Error(`Enter a valid discount, minimum spend and cap for ${label}. Percentages must be above 0 and at most 100.`);
      }
      return { kind, value, minSpend: minimum, cap };
    }

    try {
      const options = scenarios.flatMap(({ id }, index) => {
        const name = read(`${id}-name`) || `Checkout ${index + 1}`;
        const price = parseRupees(read(`${id}-price`));
        const shipping = optionalAmount(`${id}-shipping`);
        const fees = optionalAmount(`${id}-fees`);
        if (price === null || price <= 0 || shipping === null || fees === null) {
          throw new Error(`Enter a positive item price and valid charges for ${name}.`);
        }
        const coupon = readOffer(`${id}-coupon`, `the coupon in ${name}`);
        const offer = readOffer(`${id}-bank`, `the bank offer in ${name}`);
        const delivery = read(`${id}-bank-delivery`) === "cashback" ? "cashback" : "instant";
        const bank = offer ? { ...offer, delivery } as const : null;
        const canStack = form.has(`${id}-stack`);
        const choices = calculateCheckoutOptions({ price, shipping, fees, coupon, bank, canStack });
        if (coupon && price < coupon.minSpend) notes.push(`${name} is below the coupon’s minimum spend.`);
        if (bank && price < bank.minSpend) notes.push(`${name} is below the bank offer’s minimum spend.`);
        if (canStack && choices.some(choice => choice.id === "coupon") && choices.some(choice => choice.id === "bank") &&
          !choices.some(choice => choice.id === "combined")) {
          notes.push(`In ${name}, the bank offer yields no savings after applying the coupon. Check the remaining subtotal and minimum spend.`);
        }
        return choices.map(choice => ({ ...choice, seller: name, key: `${id}-${choice.id}` }));
      });
      setResults(options.sort((a, b) => a.effective - b.effective || a.payNow - b.payNow));
      setNotice(notes.join(" "));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Check your prices and try again.");
    }
  }

  const bestEffective = results[0]?.effective;
  const lowestDue = results.length ? Math.min(...results.map(result => result.payNow)) : null;

  return (
    <section id="checkout" className="price-tools-panel" aria-labelledby="checkout-title">
      <h2 id="checkout-title">Effective price calculator &amp; offer comparison</h2>
      <p>Enter prices and offer terms from the retailer. Add another checkout to compare stores or try a different coupon or card.</p>
      <form onSubmit={compare} onChange={clearResults}>
        <div className="price-tools-scenarios">
          {scenarios.map((scenario, index) => <fieldset key={scenario.id}>
            <legend>Checkout {index + 1}</legend>
            <div className="price-tools-fields">
              <label>Store or offer label<input name={`${scenario.id}-name`} maxLength={80} defaultValue={scenario.name} /></label>
              <AmountField name={`${scenario.id}-price`} label="Item price (₹)" initial={scenario.price} />
              <AmountField name={`${scenario.id}-shipping`} label="Delivery (₹)" />
              <AmountField name={`${scenario.id}-fees`} label="Other fees (₹)" />
            </div>
            <OfferFields prefix={`${scenario.id}-coupon`} bank={false} />
            <OfferFields prefix={`${scenario.id}-bank`} bank />
            <label className="price-tools-check"><input type="checkbox" name={`${scenario.id}-stack`} /> Retailer allows this coupon with this bank offer</label>
            {scenarios.length > 1 && <button type="button" className="price-tools-secondary" onClick={() => {
              setScenarios(current => current.filter(item => item.id !== scenario.id));
              clearResults();
            }}>Remove checkout {index + 1}</button>}
          </fieldset>)}
        </div>
        <p className="price-tools-note">Blank charges count as ₹0. Stacked offers use the item subtotal after the coupon for bank eligibility and savings. Delivery and fees are added to the total.</p>
        <div className="price-tools-actions">
          <button type="submit">Calculate &amp; compare</button>
          {scenarios.length < 6 && <button type="button" className="price-tools-secondary" onClick={() => {
            const id = nextId.current++;
            setScenarios(current => [...current, { id, name: "", price: "" }]);
            clearResults();
          }}>Add checkout</button>}
        </div>
      </form>
      {error && <p role="alert" className="price-tools-error">{error}</p>}
      <div aria-live="polite">
        {lowestDue !== null && bestEffective !== undefined && <>
          <p className="price-tools-result"><strong>{formatPaise(lowestDue)}</strong> lowest upfront · <strong>{formatPaise(bestEffective)}</strong> lowest after cashback</p>
          {notice && <p className="price-tools-note">{notice}</p>}
          <div className="price-tools-table" tabIndex={0} role="region" aria-label="Checkout comparison">
            <table>
              <thead><tr><th scope="col">Checkout</th><th scope="col">Offer</th><th scope="col">Pay now</th><th scope="col">Cashback later</th><th scope="col">Effective price</th></tr></thead>
              <tbody>{results.map(result => <tr key={result.key}>
                <th scope="row">{result.seller}</th><td>{optionNames[result.id]}</td>
                <td>{formatPaise(result.payNow)}{result.payNow === lowestDue && <small>Lowest upfront</small>}</td>
                <td>{formatPaise(result.cashback)}</td>
                <td>{formatPaise(result.effective)}{result.effective === bestEffective && <small>Lowest effective</small>}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      </div>
    </section>
  );
}
