# Mythivex online shop and show pickup

The website and printed QR point to one seller’s listed singles. The marketplace homepage and sitemap remain in components/marketplace-home.tsx and lib/marketplace-sitemap.ts. Existing deep links still work.

## Configure before launch

1. Set NEXT_PUBLIC_SITE_URL to the canonical HTTPS shop origin. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Keep SUPABASE_SERVICE_ROLE_KEY server-side.
2. Check single_inventory_items exists. Review supabase/migrations/20261216190000_card_show.sql against the target schema. For a fresh installation, apply it once. If an earlier version already ran, do not replay the create statements. Add checkout_id (unique text), delivery (jsonb), shipping_cents (integer), charged_total (bigint) to show_orders and replace show_api using the updated function body, retaining service-role-only access. Verify permissions and test on staging first.
3. Open /card-show as the intended seller. Set the show name and import staged singles. List only copies set aside for sale. Check prices and private bin locations. Copy the full UUID from the Buyer view URL into MYTHIVEX_STORE_CODE, lowercase. Do not use the short code. This makes the selected table reachable online even when pickup is closed. Remove listings to stop selling specific cards. To take the shop offline, close pickup and unset the store code, then redeploy. Keep payment notifications active for outstanding orders.
4. Configure Stripe in test mode first. Set STRIPE_SECRET_KEY and SHOW_STRIPE_WEBHOOK_SECRET for the same account and environment. Subscribe https://YOUR-HOST/api/card-show/webhook to checkout.session.completed and checkout.session.expired. Verify Stripe Tax configuration and registrations, receipt settings, CAD payments and card acceptance. Set SHOW_CA_SHIPPING_CENTS to the approved Canada-wide flat shipping amount in integer cents before tax. Zero explicitly enables free delivery. Unset disables shipping checkout. No rate was assumed.
5. Build with npm run build -- --webpack and deployment-specific settings. Never deploy a build made with local test values. Use a single canonical domain for QR signs and payment returns so the same browser can recover its saved order.

## Acceptance checks before enabling live payments

- With pickup closed, shop from the homepage. Verify an unlisted card stays hidden. Open a copied basket link in another browser and check quantities, prices and unavailable cards. Links contain a snapshot of selections. They do not sync edits or transfer order access.
- Use Stripe test cards to verify a Canadian delivery address, shipping, tax, payment, receipt, cancellation, expiry and retry. Match the final Stripe amount to the seller order. Confirm the dashboard moves to packing exactly once, inventory drops once and the seller can mark it shipped. Check webhook deliveries. Switch to live keys only after these checks pass.
- Open pickup. On cellular data, scan the printed QR and try the eight-character code. Request and cancel a pickup. Confirm the phone updates and stock returns. Print signs from the final domain only.

## Operating the shop

Saved baskets do not hold stock. Pickup holds last 20 minutes. The seller confirms pickup payment and handover before marking it collected. Closing pickup stops new pickup requests and leaves the online shop available.

Stripe checkout holds stock for a 35-minute session. Only a verified paid session advances to packing. Expiry releases units after Stripe confirms it. Use Check with Stripe for delayed notifications. Never ship an awaiting-payment order. The seller dashboard contains shipping addresses and email. Keep it private. Use the separate customer screen on a second monitor.

Postage purchase, tracking, returns, refunds and restocking after refunds are manual. A basket link is for continuing shopping, not proof of payment.
