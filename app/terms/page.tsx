import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service | ShopSplit",
  description: "Terms and conditions for using ShopSplit.",
};

export default function TermsPage() {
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

      <h1>Terms of Service</h1>
      <p>Last updated: 22 December 2026</p>

      <h2>1. Acceptance of Terms</h2>
      <p>
        By using ShopSplit, you agree to these Terms of Service
        and acknowledge our Privacy Policy.
      </p>

      <h2>2. About ShopSplit</h2>
      <p>
        ShopSplit is a shopping comparison platform that helps
        users discover products and compare available prices
        across online retailers.
      </p>

      <h2>3. User Accounts</h2>
      <p>
        Users must provide accurate account information and
        protect their login credentials. Users must not access
        another person's account without permission.
      </p>

      <h2>4. Product Information and Pricing</h2>
      <p>
        Product prices, availability, ratings and delivery
        information may change. Users should verify all
        information directly with the retailer before purchasing.
        ShopSplit does not guarantee complete retailer coverage
        or real-time price accuracy.
      </p>

      <h2>5. Purchases and Payments</h2>
      <p>
        Purchases are completed directly on third-party
        retailer websites. ShopSplit does not process payments
        for these purchases. Delivery, returns, refunds and
        warranties are governed by the respective retailer.
      </p>

      <h2>6. Affiliate Disclosure</h2>
      <p>
        ShopSplit may earn commissions through eligible
        affiliate links. Users should review the final price
        and purchase conditions on the retailer website.
      </p>

      <h2>7. SplitCoins and Rewards</h2>
      <p>
        Reward features may be introduced subject to separate
        eligibility and programme conditions. Rewards are not
        guaranteed for purchases or retailer link clicks.
        Any redemption options will be explained before
        the relevant reward programme becomes available.
      </p>

      <h2>8. Acceptable Use</h2>
      <p>Users must not:</p>
      <ul>
        <li>Attempt unauthorised access to accounts or systems.</li>
        <li>Manipulate rewards or create fraudulent accounts.</li>
        <li>Abuse automated searches or platform resources.</li>
        <li>Use ShopSplit for unlawful or fraudulent activities.</li>
      </ul>

      <h2>9. Intellectual Property</h2>
      <p>
        ShopSplit branding and original content belong to
        their respective owners. Third-party product images,
        trademarks and retailer names remain the property
        of their respective rights holders.
      </p>

      <h2>10. Service Availability</h2>
      <p>
        ShopSplit may experience interruptions, maintenance
        or changes to available features and retailer coverage.
      </p>

      <h2>11. Limitation of Responsibility</h2>
      <p>
        To the extent permitted by applicable law, ShopSplit
        is not responsible for independent retailer actions,
        inaccurate third-party listings or retailer disputes.
        Nothing in these terms excludes mandatory consumer rights.
      </p>

      <h2>12. Account Suspension</h2>
      <p>
        ShopSplit may restrict accounts where reasonably
        necessary to prevent fraud, abuse or security threats.
      </p>

      <h2>13. Changes to Terms</h2>
      <p>
        These terms may be updated as the platform evolves.
        Updated terms will be published on this page.
      </p>

      <h2>14. Contact Us</h2>
      <p>
        For questions or complaints, please contact:
        <a href="mailto:support@shopsplit.in">support@shopsplit.in</a>
      </p>

      <Link href="/privacy" style={{ color: "#9575cd" }}>
        Privacy Policy
      </Link>
    </main>
  );
}
