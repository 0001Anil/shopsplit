import BackNav from "../../components/BackNav";
import "../../account.css";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "../../../lib/auth/require-user";
import SettingsForm from "./SettingsForm";

export const metadata: Metadata = {
  title: "Profile Settings | ShopSplit",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const auth = await requireUser();
  if (!auth) redirect("/login");

  const profile = await auth.db.prepare(`
    SELECT u.name, u.email, COALESCE(p.save_search_history, 1) AS save_search_history
    FROM users u
    LEFT JOIN account_preferences p ON p.user_id = u.id
    WHERE u.id = ? AND u.email_verified = 1
  `).bind(auth.userId).first<{ name: string; email: string; save_search_history: number }>();

  return (
    <main className="shell dashboard-page settings-page">
      <nav className="wishlist-nav" aria-label="Settings navigation">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/profile">My account</Link>
      </nav>

      <header className="dashboard-hero">
        <div className="dashboard-profile">
          <h1>Profile settings</h1>
          <p>Manage your account information, sign-in, and search privacy.</p>
        </div>
      </header>

      {profile ? <SettingsForm initial={{
        name: profile.name, email: profile.email, saveSearchHistory: profile.save_search_history === 1,
      }} /> : <p role="alert">Your profile is temporarily unavailable.</p>}
    </main>
  );
}
