import BackNav from "../components/BackNav";
import "../account.css";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "../../lib/auth/require-user";
import { getLiveShoppingPaused } from "../../lib/admin/controls";
import { priceAlertsAvailable, priceHistoryAvailable, priceTrackingAvailable } from "../../lib/price-tracking/server-config";
import AdminAction from "./AdminAction";

export const metadata: Metadata = {
  title: "ShopSplit Administration",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const pageSize = 20;
const countFormat = new Intl.NumberFormat("en-IN");
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function formatDate(value: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormat.format(date);
}

type Member = {
  id: string;
  name: string;
  email: string;
  created_at: string | null;
  email_verified: number;
  suspended: number;
};

type Counts = { accounts: number; wishlists: number; watches: number; rewards: number };
type AuditItem = { id: number; actor: string; target: string | null; kind: string; active: number; created_at: string };

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const auth = await requireUser();
  if (!auth) redirect("/login");
  if (!auth.isAdmin) notFound();

  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const page = typeof params.page === "string" && /^[1-9][0-9]{0,5}$/.test(params.page)
    ? Number(params.page) : 1;

  const [counts, members, audit, paused, tracking, history, alerts] = await Promise.all([
    auth.db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM users) AS accounts,
        (SELECT COUNT(*) FROM wishlists) AS wishlists,
        (SELECT COUNT(*) FROM price_watches WHERE active = 1) AS watches,
        (SELECT COUNT(*) FROM reward_transactions) AS rewards
    `).first<Counts>(),
    auth.db.prepare(`
      SELECT u.id, u.name, u.email, u.created_at, u.email_verified,
        COALESCE((SELECT active FROM admin_actions
          WHERE kind = 'account_suspended' AND target_user_id = u.id
          ORDER BY id DESC LIMIT 1), 0) AS suspended
      FROM users u
      WHERE ? = '' OR instr(lower(u.email), lower(?)) > 0 OR instr(lower(u.name), lower(?)) > 0
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT ? OFFSET ?
    `).bind(query, query, query, pageSize + 1, (page - 1) * pageSize).all<Member>(),
    auth.db.prepare(`
      SELECT a.id, actor.name AS actor, target.email AS target, a.kind, a.active, a.created_at
      FROM admin_actions a
      JOIN users actor ON actor.id = a.actor_user_id
      LEFT JOIN users target ON target.id = a.target_user_id
      ORDER BY a.id DESC LIMIT 12
    `).all<AuditItem>(),
    getLiveShoppingPaused(auth.db),
    priceTrackingAvailable(),
    priceHistoryAvailable(),
    priceAlertsAvailable(),
  ]);

  function pageLink(number: number) {
    const search = new URLSearchParams({ page: String(number) });
    if (query) search.set("q", query);
    return `/admin?${search.toString()}#members`;
  }

  return (
    <main className="shell dashboard-page admin-page">
      <nav className="wishlist-nav" aria-label="Administration navigation">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/profile">My account</Link>
      </nav>

      <header className="dashboard-hero">
        <div className="dashboard-profile">
          <h1>ShopSplit administration</h1>
          <p>Manage accounts and monitor storefront activity.</p>
          <Link href="/admin/gift-cards" className="account-action">Gift cards and SplitCoins</Link>
        </div>
      </header>

      {counts && (
        <dl className="dashboard-stats admin-stats" aria-label="Site totals">
          {([
            ["Accounts", counts.accounts], ["Saved products", counts.wishlists],
            ["Active price watches", counts.watches], ["Reward transactions", counts.rewards],
          ] as const).map(([label, value]) => (
            <div className="dashboard-stat" key={label}>
              <dt>{label}</dt><dd><strong>{countFormat.format(value)}</strong></dd>
            </div>
          ))}
        </dl>
      )}

      <section className="wallet-history" id="members" aria-labelledby="member-heading">
        <h2 id="member-heading">Users</h2>
        <form className="admin-search" action="/admin#members" method="get" role="search">
          <label htmlFor="find-member">Search by name or email</label>
          <input id="find-member" type="search" name="q" defaultValue={query} maxLength={120} />
          <button className="account-action" type="submit">Search</button>
          {query && <Link href="/admin#members">Clear search</Link>}
        </form>

        {members.results.length ? (
          <ul className="admin-members">
            {members.results.slice(0, pageSize).map(member => {
              const suspended = member.suspended === 1;
              const administrator = auth.adminIds.includes(member.id);
              return (
                <li key={member.id}>
                  <div className="admin-member-info">
                    <strong>{member.name}</strong>
                    <span>{member.email}</span>
                    <small>Joined {formatDate(member.created_at)}</small>
                  </div>
                  <div className="admin-status">
                    {administrator && <span>Administrator</span>}
                    <span data-suspended={suspended}>{suspended ? "Suspended" : "Active"}</span>
                    {member.email_verified !== 1 && <span>Email unverified</span>}
                  </div>
                  {!administrator && (
                    <AdminAction
                      change={{ kind: "account_suspended", targetUserId: member.id, active: !suspended }}
                      label={suspended ? "Restore access" : "Suspend access"}
                      description={suspended
                        ? `Allow ${member.name} to use their ShopSplit account again.`
                        : `Block ${member.name} from signing in and using account features.`}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        ) : <p>No users found.</p>}

        {(page > 1 || members.results.length > pageSize) && (
          <nav className="admin-pagination" aria-label="User list pages">
            {page > 1 && <Link href={pageLink(page - 1)}>Previous page</Link>}
            <span>Page {page}</span>
            {members.results.length > pageSize && <Link href={pageLink(page + 1)}>Next page</Link>}
          </nav>
        )}
      </section>

      <div className="admin-panels">
        <section className="wallet-history" aria-labelledby="storefront-heading">
          <h2 id="storefront-heading">Storefront controls</h2>
          <dl className="admin-services">
            <div><dt>Live shopping lookups</dt><dd>{paused ? "Paused" : "Allowed"}</dd></div>
            <div><dt>Price tracking</dt><dd>{tracking ? "Enabled" : "Disabled"}</dd></div>
            <div><dt>Price history</dt><dd>{history ? "Enabled" : "Disabled"}</dd></div>
            <div><dt>Email price alerts</dt><dd>{alerts ? "Enabled" : "Disabled"}</dd></div>
          </dl>
          <AdminAction
            change={{ kind: "live_shopping_paused", targetUserId: null, active: !paused }}
            label={paused ? "Resume live lookups" : "Pause live lookups"}
            description={paused
              ? "Allow live product search and comparison through the configured provider."
              : "Show direct retailer links in search while live search and comparison are paused."}
          />
        </section>

        <section className="wallet-history" aria-labelledby="audit-heading">
          <h2 id="audit-heading">Recent admin activity</h2>
          {audit.results.length ? (
            <ul className="admin-audit">
              {audit.results.map(item => (
                <li key={item.id}>
                  <strong>{item.kind === "account_suspended"
                    ? `${item.active ? "Suspended" : "Restored"} ${item.target}`
                    : `${item.active ? "Paused" : "Resumed"} live shopping lookups`}</strong>
                  <span>{item.actor} · {formatDate(item.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <p>Admin changes will appear here.</p>}
        </section>
      </div>
    </main>
  );
}
