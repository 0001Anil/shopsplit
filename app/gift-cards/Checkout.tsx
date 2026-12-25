"use client";

import { useRef, useState } from "react";
import { quoteGiftcard, type GiftcardPolicy } from "../../lib/giftcards/config";
import { formatINR } from "../../lib/giftcards/display";

type Props = { product: { id: string; face_paise: number; terms_url: string }; balance: number; policy: GiftcardPolicy }
  | { orderId: string };

export default function Checkout(props: Props) {
  const useCoins = false;
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const requestId = useRef<string>(null);
  const quote = "product" in props ? quoteGiftcard(props.product.face_paise, props.balance, useCoins, props.policy) : null;

  async function begin() {
    setBusy(true);
    setMessage("");
    requestId.current ??= crypto.randomUUID();
    try {
      const body = "orderId" in props ? { orderId: props.orderId } : {
        requestId: requestId.current, productId: props.product.id, termsUrl: props.product.terms_url,
        useCoins, acceptedTerms: accepted, ...quote,
      };
      const response = await fetch("/api/gift-cards/orders", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (response.status === 401) return window.location.assign("/login");
      const result = await response.json() as { orderId?: string; url?: string | null; message?: string };
      if (!response.ok) { setMessage(result.message ?? "Could not start checkout."); return; }
      if (result.url) return window.location.assign(result.url);
      if (result.orderId && !("orderId" in props)) return window.location.assign(`/gift-cards/orders/${result.orderId}`);
      setMessage("Checkout is unavailable or no longer payable. Reload this order for its latest status.");
    } catch {
      setMessage("Could not reach checkout. Try again to resume the same order.");
    } finally { setBusy(false); }
  }

  return (
    <div className="gift-checkout">
      {quote && "product" in props && <>
        <p>SplitCoins redemption is coming soon.</p>
        <p>Pay <strong>{formatINR(quote.due)}</strong>{quote.earned > 0 && <> · Earn {quote.earned} SplitCoins</>}</p>
        {quote.earned > 0 && <p>Purchase coins clear {props.policy.hold_days} days after gift card delivery.</p>}
        <label><input type="checkbox" checked={accepted} disabled={busy}
          onChange={event => setAccepted(event.target.checked)} />
          <span>I agree to the <a href={props.product.terms_url} target="_blank" rel="noreferrer">brand voucher terms</a>
            {" and the "}<a href="/terms#gift-cards" target="_blank" rel="noreferrer">gift card purchase terms</a>.</span>
        </label>
      </>}
      <button className="account-action" type="button" onClick={begin} disabled={busy || (quote !== null && !accepted)}>
        {busy ? "Opening checkout…" : quote ? "Continue to Razorpay" : "Resume payment"}
      </button>
      {message && <p role="alert" className="settings-feedback">{message}</p>}
    </div>
  );
}
