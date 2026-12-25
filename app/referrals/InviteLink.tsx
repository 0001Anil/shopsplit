"use client";

import { useState } from "react";

export default function InviteLink({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  const url = "https://shopsplit.in/ref/" + code;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage("Select the link above to copy it manually.");
    }
  }
  return <>
    <label className="referral-url">Your invitation link
      <input readOnly value={url} onFocus={event => event.currentTarget.select()} />
    </label>
    <button className="account-action" onClick={copy}>Copy link</button>
    <p role="status">{message}</p>
  </>;
}
