"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Settings = { name: string; email: string; saveSearchHistory: boolean };
type Notice = { message: string; error: boolean };

export default function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [saveSearchHistory, setSaveSearchHistory] = useState(initial.saveSearchHistory);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [signOutError, setSignOutError] = useState("");
  const dirty = name.trim() !== saved.name || saveSearchHistory !== saved.saveSearchHistory;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || saving || signingOut) return;
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      setNotice({ message: "Enter a name between 2 and 80 characters.", error: true });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, saveSearchHistory }),
      });
      if (response.status === 401) return router.replace("/login");
      const data = await response.json() as { message: string; user?: { name: string; email: string } };
      setNotice({ message: data.message, error: !response.ok });
      if (response.ok && data.user) {
        setName(data.user.name);
        setSaved({ ...data.user, saveSearchHistory });
        router.refresh();
      }
    } catch {
      setNotice({ message: "Unable to save your settings. Please try again.", error: true });
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign-out failed");
      window.location.assign("/");
    } catch {
      setSignOutError("Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <>
      <form onSubmit={save}>
        <section className="wallet-history settings-panel" aria-labelledby="personal-heading">
          <h2 id="personal-heading">Personal information</h2>
          <label htmlFor="display-name">Display name</label>
          <input id="display-name" autoComplete="name" minLength={2} maxLength={80}
            required value={name} disabled={saving || signingOut}
            onChange={event => { setName(event.target.value); setNotice(null); }} />
          <label htmlFor="account-email">Verified sign-in email</label>
          <input id="account-email" autoComplete="email" type="email" value={saved.email} readOnly />
          <p>Contact <a href="mailto:support@shopsplit.in">ShopSplit support</a> for help with your sign-in email.</p>
        </section>

        <section className="wallet-history settings-panel" aria-labelledby="privacy-heading">
          <h2 id="privacy-heading">Search privacy</h2>
          <label className="settings-checkbox" htmlFor="save-history">
            <input id="save-history" type="checkbox" checked={saveSearchHistory}
              disabled={saving || signingOut} aria-describedby="save-history-help"
              onChange={event => { setSaveSearchHistory(event.target.checked); setNotice(null); }} />
            Save my future searches
          </label>
          <p id="save-history-help">You can review or clear previously saved searches in <Link href="/search-history">search history</Link>.</p>
        </section>

        <div className="settings-save">
          <button className="account-action" type="submit" disabled={!dirty || saving || signingOut}>
            {saving ? "Saving…" : "Save settings"}
          </button>
          {notice && <p className="settings-feedback" role={notice.error ? "alert" : "status"}>{notice.message}</p>}
        </div>
      </form>

      <section className="wallet-history settings-panel" aria-labelledby="security-heading">
        <h2 id="security-heading">Sign-in and security</h2>
        <p>For an email-and-password login, use ShopSplit’s password reset. If you sign in with Google, manage your password in your Google Account.</p>
        <div className="settings-security-actions">
          <Link href="/forgot-password">Reset password</Link>
          <button type="button" disabled={saving || signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign out of this device"}
          </button>
        </div>
        {signOutError && <p className="settings-feedback" role="alert">{signOutError}</p>}
      </section>
    </>
  );
}
