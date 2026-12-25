import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | ShopSplit",
  description: "Learn how ShopSplit handles your personal information.",
};

export default function PrivacyPage() {
  return (
    <main style={{
      maxWidth: 850,
      margin: "40px auto",
      padding: "32px",
      background: "#ffffff",
      borderRadius: 24,
      color: "#29243b",
      lineHeight: 1.8
    }}>
      <Link href="/" style={{ color: "#9575cd" }}>
        Back to ShopSplit
      </Link>

      <h1>Privacy Policy</h1>
      <p>Last updated: 22 December 2026</p>

      <h2>1. Introduction</h2>
      <p>
        ShopSplit is an online shopping comparison platform.
        This policy explains how we collect, use and handle
        personal information when you use our services.
      </p>

      <h2>2. Information We Collect</h2>
      <ul>
        <li>Name and email address.</li>
        <li>Account and authentication information.</li>
        <li>Basic Google profile information when you use Google sign-in.</li>
        <li>Product search queries and technical request information.</li>
        <li>Account activity and reward wallet records, where applicable.</li>
      </ul>

      <h2>3. How We Use Information</h2>
      <ul>
        <li>To create and manage user accounts.</li>
        <li>To authenticate users securely.</li>
        <li>To provide product search and comparison services.</li>
        <li>To manage reward balances where available.</li>
        <li>To prevent abuse and maintain platform security.</li>
      </ul>

      <h2>4. Google Sign-In</h2>
      <p>
        ShopSplit uses Google authentication through Supabase.
        Basic account information is used for authentication
        and account management. ShopSplit does not receive
        your Google account password.
      </p>

      <h2>5. Cookies and Sessions</h2>
      <p>
        We use authentication cookies to maintain login sessions
        and support account security.
      </p>

      <h2>6. Third-Party Services</h2>
      <p>
        ShopSplit uses services including Google, Supabase,
        Cloudflare, SerpApi and Resend to support authentication,
        hosting, product searches and account communications.
        Information may be processed by these providers as
        necessary to deliver their services.
      </p>

      <h2>7. Retailer and Affiliate Links</h2>
      <p>
        ShopSplit may provide links to third-party retailers.
        These websites operate under their own privacy policies.
        Eligible affiliate links may generate a commission for
        ShopSplit.
      </p>

      <h2>8. Data Security</h2>
      <p>
        We use authentication controls, encrypted connections
        and other security measures to protect user information.
        However, no online service can guarantee absolute security.
      </p>

      <h2>9. Data Retention</h2>
      <p>
        Information may be retained as necessary to provide
        services, maintain security, resolve disputes and
        meet applicable obligations.
      </p>

      <h2>10. Your Privacy Rights</h2>
      <p>
        Subject to applicable law, users may request access,
        correction or deletion of their personal information.
        Users can submit these requests by emailing
        support@shopsplit.in from their registered email address.
        We may verify account ownership before processing requests.
        Certain records may be retained where required for
        security or applicable legal obligations.
      </p>

      <h2>11. Policy Updates</h2>
      <p>
        This policy may be updated as our services evolve.
        Changes will be published on this page.
      </p>

      <h2>12. Contact Us</h2>
      <p>
        For privacy-related enquiries, please contact:
        <a href="mailto:support@shopsplit.in">support@shopsplit.in</a>
      </p>

      <Link href="/terms" style={{ color: "#9575cd" }}>
        Terms of Service
      </Link>
    <section>
  <h2>Saved Products and Search History</h2>
  <p>
    Registered users can save up to 200 products in their wishlist
    and retain up to 100 distinct recent searches in their account.
    This information supports personalised shopping features,
    recent searches and dashboard statistics.
  </p>
  <p>
    Users can remove saved products, delete individual search
    history entries or clear their entire account search history.
    Profile settings let users turn off saving future searches to their account.
    Clearing account search history does not necessarily remove
    separate technical logs or records retained by service providers.
  </p>
    <p>For ShopSplit gift card orders, Razorpay handles payment details and the gift card supplier receives the verified delivery email and the information required to fulfil the order.</p>
  <p>
    Saved product prices are historical snapshots and may differ
    from current retailer prices.
  </p>
</section>
</main>
  );
}
