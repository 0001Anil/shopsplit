# ShopSplit market pages

Run `node tests/market.mjs` with the project's Node 26 environment and installed dependencies. It uses an in-memory SQLite database and mocked authentication.

## Release

Apply the additive migration before publishing the app. Use `--local` for development. The production command is

```powershell
npx wrangler d1 execute shopsplit-db --remote --file database/migrations/05501-public-prices.sql
```

Use the usual `npm run deploy` workflow. Check /deals/today, /price-history/iphone-17, /membership and /sitemap.xml. If rolling back the app, leave the separate public_prices table intact to preserve observations.

## Coverage

Configure models and accepted variants in lib/products/catalog.ts. Each model requires a manufacturer reference, a title pattern, price bounds and variant checks. Add positive and negative matching tests when adding variants.

Fresh successful SerpApi searches record matching offers when both PRICE_TRACKING_ENABLED and PRICE_HISTORY_ENABLED are true. Cached searches, unavailable offers and watchlist refreshes do not create records. Amazon India results link to the store using the public tracking ID in lib/affiliate/amazon.ts. Third-party Amazon prices are excluded from reports and tracking. There are no scheduled public lookups or retrospective imports. Existing search limits still apply. Public pages never read customer watchlists. Each retailer contributes one latest observation per model per Indian date, across colours. Prices below the configured model floor or above ₹200,000 are rejected.

## Optional commercial settings

Configure these server-side Cloudflare bindings only when the corresponding agreements are in place. Keep IDs and bearer tokens out of public build variables.

- Set SPONSOR_NAME and SPONSOR_MODEL to a display name and a catalogue slug. One labelled placement appears on /deals/today without changing the ordering of offers. Clear the bindings when the campaign ends.
- MARKET_MEMBER_IDS is a comma-separated allowlist of verified account IDs. Members see reports, on-page percentage alerts and downloads at /membership. Remove an ID to revoke access. Existing watchlist notifications remain separate. Billing and automatic renewals are not enabled.
- MARKET_API_KEY is a single private bearer key of at least 32 characters. Generate a random key and store it as a Worker secret. Rotate or remove it to revoke access. Confirm redistribution rights before licensing the data. The endpoint GET /api/market/{slug} returns 90 Indian calendar days of store observations with UTC timestamps. The shared key and each member are limited to 30 requests per minute. Response codes include 401, 403, 404 and 429.

No optional settings are needed for the public pages.
