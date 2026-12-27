import BackNav from "../components/BackNav";
import "../account.css";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "../../lib/auth/require-user";

export const metadata: Metadata = {
  title: "My Account | ShopSplit",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const accountLinks = [
  { href: "/dashboard", icon: "▦", title: "Dashboard", description: "See your shopping activity at a glance." },
  { href: "/wallet", icon: "◈", title: "SplitCoins wallet", description: "View your points and reward activity." },
  { href: "/wishlist", icon: "♡", title: "Wishlist", description: "View and manage saved products." },
  { href: "/price-tracking", icon: "↓", title: "Price watchlist", description: "Manage tracked products and target prices." },
  { href: "/profile/edit", icon: "✎", title: "Profile settings", description: "Manage your name, security, and search privacy." },
];

async function loadAccount() {
  try {
    const auth = await requireUser();
    if (!auth) return { status: "guest" } as const;

    const searches = await auth.db.prepare(`
      SELECT id, query
      FROM search_history
      WHERE user_id = ?
      ORDER BY last_searched_at DESC, id DESC
      LIMIT 5
    `).bind(auth.userId).all<{ id: string; query: string }>().catch(() => null);

    return { status: "ready", account: auth.profile, isAdmin: auth.isAdmin, searches: searches?.results } as const;
  } catch {
    return { status: "error" } as const;
  }
}

export default async function ProfilePage() {
  const result = await loadAccount();
  if (result.status === "guest") redirect("/login");

  return (
    <main className="shell dashboard-page">
      <nav className="wishlist-nav" aria-label="Account navigation">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/">Continue shopping</Link>
      </nav>

      {result.status === "error" ? (
        <section className="wallet-history" role="alert">
          <h1>Account temporarily unavailable</h1>
          <p>Please try again in a moment.</p>
          <a className="account-action" href="/profile">Try again</a>
        </section>
      ) : (
        <>
          <header className="dashboard-hero">
            <div className="dashboard-avatar" aria-hidden="true">
              {Array.from(result.account.name.trim())[0]?.toUpperCase() || "S"}
            </div>
            <div className="dashboard-profile">
              <h1>My account</h1>
              <p>{result.account.name}</p>
              <p>{result.account.email}</p>
              {result.isAdmin && <Link className="account-action" href="/admin" prefetch={false}>Open admin dashboard</Link>}
            </div>
          </header>

          <nav className="account-shortcuts" aria-label="Account tools">
            {accountLinks.map(link => (
              <Link href={link.href} className="dashboard-shortcut" key={link.href} prefetch={false}>
                <span aria-hidden="true">{link.icon}</span>
                <div>
                  <h2>{link.title}</h2>
                  <p>{link.description}</p>
                </div>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            ))}
          </nav>

          <section className="wallet-history" aria-labelledby="recent-searches-title">
            <div className="account-section-heading">
              <h2 id="recent-searches-title">Recent searches</h2>
              <Link href="/search-history">View search history</Link>
            </div>
            {result.searches?.length ? (
              <ul className="profile-searches">
                {result.searches.map(search => (
                  <li key={search.id}>
                    <Link href={`/?q=${encodeURIComponent(search.query)}`} prefetch={false}>{search.query}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{result.searches ? "Your recent product searches will appear here." : "Recent searches are temporarily unavailable."}</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
