# ShopSplit starter

## Gift cards and SplitCoins

The gift card shop is at `/gift-cards`, with reward rules, approved catalog entries, and reconciliation controls at `/admin/gift-cards`. Apply `database/migrations/05301-giftcards-and-splitcoins.sql` after the wallet and administration migrations. The initial policy keeps checkout and rewards off until an administrator sets the rates.

1. Obtain Xoxoday Plum Rewards API access and written approval for selling the selected Indian brands and denominations on ShopSplit, including any pricing or incentive restrictions. Fund and monitor the supplier wallet. Use the sandbox before requesting production activation.
2. Obtain Razorpay approval for the same gift card sales category. Configure a Razorpay webhook at `https://shopsplit.in/api/gift-cards/razorpay` for `payment_link.paid`, `payment_link.expired`, `payment_link.cancelled`, `refund.processed`, `payment.dispute.created`, and `payment.dispute.lost`.
3. Set `GIFT_CARD_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_GIFTCARD_WEBHOOK_SECRET`, and `XOXODAY_ACCESS_TOKEN` in the Worker. Use matching sandbox credentials in test mode. For live supplier calls, configure a Workers VPC Network binding named `XOXODAY_EGRESS` with `network_id: "cf1:network"`, route the Xoxoday destination through an assigned static Gateway egress IP, and have Xoxoday allowlist that IP. Test mode can call the supplier sandbox directly from an allowlisted development network. Rotate the supplier’s access token before it expires.
4. Walk through payment, email delivery, expiration, and refund handling in the sandbox. Enter only approved product IDs, denominations, and issuer terms. Publish the applicable customer refund and delivery terms before opening checkout. Set reward rates and the hold period in the admin dashboard. A verified-account bonus is paid once per account, and a qualifying referral is split between verification and the first eligible gift card order. In-flight orders keep their original reward terms.

Refunds are initiated in Razorpay after confirming issuer status. The admin dashboard can verify a completed refund and a supplier cancellation before restoring coins reserved for a card already sent to the supplier. Payment disputes and supplier exceptions require manual review. Neither supplier credentials nor voucher codes are exposed in the storefront.

## Administration setup

Apply `database/migrations/05201-admin-and-account-settings.sql` to the target D1 database before deploying the administration and settings release. For the production `shopsplit-db` binding, run `npx wrangler d1 execute shopsplit-db --remote --file database/migrations/05201-admin-and-account-settings.sql`.

Set `SHOP_SPLIT_ADMIN_USER_IDS` as a Worker secret with `npx wrangler secret put SHOP_SPLIT_ADMIN_USER_IDS`. Supply a comma-separated list of existing, verified Supabase Auth user IDs. For local development, put the same variable in the ignored `.dev.vars` file. An authorized user can open the administrator dashboard from **My account** or visit `/admin` directly.

A beginner-friendly India-first shopping comparison website starter.

## Requirements
- Windows, macOS or Linux laptop
- Node.js 20.9 or newer
- Visual Studio Code (recommended)
- Internet connection for installing packages

## Run locally
1. Install Node.js (LTS) from https://nodejs.org/
2. Install Visual Studio Code from https://code.visualstudio.com/
3. Extract this ZIP.
4. Open the extracted `shopsplit-starter` folder in VS Code.
5. In VS Code, open Terminal > New Terminal.
6. Run:

   npm install

7. Then run:

   npm run dev

8. Open http://localhost:3000 in your browser.

## What works now
- Pastel responsive homepage
- Search box and category shortcuts
- Three separate store columns
- Direct search links to Amazon India, Flipkart and Myntra

## Important: live data is not connected yet
This starter does NOT fetch or display live product prices. For production, obtain authorised API/affiliate-feed access from each merchant or approved partner. Implement server-side adapters, product matching, price timestamps, caching, and error handling. Do not scrape sites or expose API secrets in browser code.

## Suggested next milestones
1. Create a GitHub repository and commit the starter.
2. Deploy the interface to Vercel.
3. Apply for approved merchant/affiliate access.
4. Add a server-side product search API for each approved source.
5. Match exact products by brand, model, variant, size and colour.
6. Display price, delivery charges, availability and last-updated time.
7. Add disclosures, privacy policy, terms and affiliate disclosures before public launch.
