"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminChange } from "../../lib/admin/controls";

export default function AdminAction({ change, label, description }: {
  change: AdminChange;
  label: string;
  description: string;
}) {
  const router = useRouter();
  const details = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function save() {
    setBusy(true);
    setMessage("");
    setError(false);
    try {
      const response = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const data = await response.json() as { message: string };
      setError(!response.ok);
      setMessage(data.message);
      if (response.ok) {
        if (details.current) details.current.open = false;
        router.refresh();
      }
    } catch {
      setError(true);
      setMessage("Unable to save the change. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-action">
      <details ref={details}>
        <summary>{label}</summary>
        <p>{description}</p>
        <button className="account-action" type="button" onClick={save} disabled={busy}>
          {busy ? "Saving…" : `Confirm ${label.toLowerCase()}`}
        </button>
      </details>
      {message && <p className="settings-feedback" role={error ? "alert" : "status"}>{message}</p>}
    </div>
  );
}
