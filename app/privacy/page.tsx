import BackNav from "../components/BackNav";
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
      <BackNav><Link href="/" style={{ color: "#9575cd" }}>
        ShopSplit
      </Link></BackNav>

      <h1>Privacy Policy</h1>
      <p>Last updated: 26 December 2026</p>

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
        <li>For image searches, your browser previews the photo locally. When you select Find matches, ShopSplit forwards a resized copy to SerpApi for Google Lens processing. ShopSplit does not save the photo in your account. Selecting a match starts a text search subject to your search history settings.</li>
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

      <h3>Advertising and your choices</h3>
      <p>
        Where we display Google AdSense ads, Google and its advertising partners
        may collect IP addresses, device identifiers and browsing information
        through cookies or web beacons to deliver and measure ads and prevent fraud.
        Depending on your choices, they may personalise ads based on visits to
        this and other websites. Learn{" "}
        <a href="https://policies.google.com/technologies/partner-sites">how Google uses data</a>
        {" "}or manage personalised ads in{" "}
        <a href="https://myadcenter.google.com/">My Ad Center</a>.
        You can also block or clear cookies in your browser, which may sign you out.
      </p>

      <h3>Public price reports</h3>
      <p>We use matching retailer listings from shopping searches to build price histories and member reports. These records contain a catalogue model, store, price and observation time. They exclude account details, search terms and watchlists. We use account IDs to check membership.</p>
      <h2>6. Third-Party Services</h2>
      <p>
        ShopSplit uses services including Google, Supabase,
        Cloudflare, SerpApi and Resend to support authentication,
        hosting, product searches and account communications.
        Information may be processed by these providers as
        necessary to deliver their services.
      </p>

      <h2>7. Retailer and Affiliate Links</h2>
      <p>As an Amazon Associate I earn from qualifying purchases. When you follow an Amazon.in link, Amazon receives our tracking ID and, for searches, the product keywords in the link. Amazon may use cookies to attribute purchases.</p>
      <p>
        ShopSplit may provide links to third-party retailers.
        These websites operate under their own privacy policies.
        Eligible affiliate links may generate a commission for
        ShopSplit.
      </p>

      <p>
        When IGP rewards are enabled, we associate a random click ID with
        your signed-in account, gift category and click time. Cuelinks
        receives that ID so we can match transactions and adjust SplitCoins
        for confirmed purchases or reversals.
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
