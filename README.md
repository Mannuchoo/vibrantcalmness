# Vibrantcalmness

A full-stack travel and local marketplace built with **Next.js/React**, **Node.js/Express**, and **PostgreSQL**.

## Project layout

```text
client/
  app/                 React pages (home, search, cart, marketplace, admin)
  components/          Shared navigation, footer and UI components
  lib/                 API utilities and cart state
server/
  db/database.sql      Canonical schema, constraints, indexes and seed data
  scripts/             One-time database setup scripts
  src/
    routes/            Express API route modules
    dev.js             Database bootstrap and combined development launcher
    index.js           Express server
package.json           Root run scripts
```

## Configure and run

Install dependencies at the root and in `client` and `server` if they are not already installed. Start PostgreSQL, then run the entire application from the project root:

```sh
npm run dev
```

The launcher creates the `vibrantcalmness` database if needed, applies `server/db/database.sql` (safe to re-run), starts the Express API on port `4000`, and starts the Next.js frontend on port `3000`. Press Ctrl+C to stop both processes. For database initialization only, run `npm run db:init`.

### Open the app on a phone over Wi-Fi

Connect the phone and computer to the same Wi-Fi network, run `npm run dev` on the computer, then open `http://<computer-LAN-IPv4>:3000` on the phone. On Windows, find the computer's Wi-Fi IPv4 address with `ipconfig`. The frontend and API listen on network interfaces; API requests automatically use the host opened in the phone's browser. If Windows Firewall prompts, allow Node.js on **Private networks only**. PostgreSQL remains private and its port should not be exposed to the network.

Configure these values in `server/.env` (do not commit credentials):

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | One database connection option required | PostgreSQL connection URI with permission to create the application database |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Alternative to `DATABASE_URL` | PostgreSQL connection settings; `PGDATABASE` defaults to `vibrantcalmness` |
| `JWT_SECRET` | Required for admin sign-in and protected admin endpoints | Random signing secret of at least 32 characters; keep private |
| `ADMIN_SEED_PASSWORD` | Required only when running the one-time seed | Password to hash for the initial admin account (up to 72 UTF-8 bytes); provide via the server environment |
| `PORT` | Optional | API port (default `4000`) |
| `CLIENT_PORT` | Optional | Next.js dev server port (default `3000`) |
| `CLIENT_ORIGIN` | Optional | Allowed frontend origin (default `http://localhost:3000`) |
| `CLIENT_ORIGINS` | Optional | Additional comma-separated frontend origins |
| `PAYMENT_PROMPT_URL` | Optional | Payment provider endpoint called with `{ orderId, phone, amountKes }` |
| `PAYMENT_API_TOKEN` | Optional | Bearer token for the payment prompt provider |
| `PAYMENT_WEBHOOK_SECRET` | For payment webhooks | HMAC-SHA256 signing secret; webhook signature goes in `x-payment-signature` |
| `SMTP_HOST` | For booking approval emails | SMTP server hostname |
| `SMTP_PORT` | For booking approval emails | SMTP port; port 465 uses an implicit TLS connection |
| `SMTP_USER` | For booking approval emails | SMTP authentication username |
| `SMTP_PASS` | For booking approval emails | SMTP authentication password |
| `SMTP_FROM` | For booking approval emails | Sender address/name configured with the SMTP service |

`NEXT_PUBLIC_API_URL` may be set in `client/.env.local`; it defaults to `http://localhost:4000/api`. If it points at localhost, browser requests from a LAN address automatically switch to that same computer's API host. The API accepts localhost plus private-network frontend addresses on `CLIENT_PORT`.
The payment prompt adapter expects a JSON response with an optional `reference` field. Payment provider integration credentials must be supplied by the deployment.

New admin/vendor records default to **unverified**. After completing your real email and phone verification process, an authorized operator must set both verification flags in PostgreSQL before the account can publish. For example:

```sql
UPDATE admins SET is_email_verified = TRUE, is_phone_verified = TRUE WHERE email = 'admin@example.com';
UPDATE vendors SET is_email_verified = TRUE, is_phone_verified = TRUE WHERE email = 'vendor@example.com';
```

The one-time admin seed is `node server/scripts/seedAdminOnce.js`. It reads `ADMIN_SEED_PASSWORD` from `server/.env`, stores a bcrypt hash, marks the initial admin verified, and removes its own script after a successful database query. The admin signs in at `/admin`; protected API requests use a short-lived JWT.

## Main workflows and endpoints

### Public travel catalogue

- `GET /api/properties`, `GET /api/tours`, and `GET /api/search` serve searchable stays and experiences.
- Existing booking cart flows use `POST /api/locks`, `GET /api/locks/:sessionId`, and `POST /api/cart/checkout`.
- Public UI pages include Home, Destinations, Search, Cart and Marketplace. Operations is available at `/admin`; no host/guide portal links are in the public navigation.

### Guest marketplace orders

The Marketplace page lets guests add commodities without an account, enter a phone number and share their delivery location using browser geolocation.

- `GET /api/commodities` lists active products and database prices.
- `POST /api/orders` accepts `items: [{ commodityId, quantity }]`, `phone`, `latitude`, `longitude`, `paymentOption` (`full` or `deposit`), and a unique `idempotencyToken` (or `Idempotency-Key` header). The server validates selections and computes prices/totals from PostgreSQL; created orders start as `pending`.
- Orders of **500 KES or less require full payment**. Larger orders can choose full payment or a **50% deposit**.
- If `PAYMENT_PROMPT_URL` is configured, checkout requests a phone payment prompt. `GET /api/orders/:id` returns order/payment status.
- `POST /api/payments/webhook` processes signed provider events and safely ignores duplicate event IDs. A paid webhook marks the order confirmed.

### Admin and vendor controls

- `/admin` provides an icon-led feature dashboard branded with the Vibrant calmness logo. Its Logs/Sign out drawer is closed by default and opens on demand.
- `POST /api/auth/admin/login` verifies admin credentials and returns a signed JWT. Admin API requests use `Authorization: Bearer <token>`; vendor endpoints use `x-vendor-token`.
- The admin portal manages houses, tours, tour activity categories, marketplace items, bookings, listing photos, availability, orders, and payout summaries. Updating an activity category renames matching tours, and active categories are loaded dynamically by the public search filters.
- Admins can create and update houses and tours, add booking requests and change booking status, capture house coordinates with browser geolocation, edit house arrival details (unit number, Wi-Fi, cleaner, and chef contacts), edit marketplace item visibility and image URLs, and upload or remove house/tour photos. Admin photo uploads accept batches of up to 30 JPEG, PNG, WebP or AVIF images, up to 20 MB each; original image resolution is preserved and files are served from `/uploads`. The public homepage displays live listing and location photos in a swipeable gallery, and each house or activity has a detail page with its uploaded photos.
- Booking requests can be `pending_review`, `approved`, `confirmed`, `scheduled`, `unavailable`, or `cancelled`. Admins can edit requested dates and activity times; approval, confirmation, and scheduling check for overlapping approved/confirmed/scheduled bookings and availability blocks. The Admin Bookings tab requires the admin to enter the amount actually received before approval. `PATCH /api/admin/bookings/:id/approve` atomically approves a pending request, records that amount in `booking_payments`, updates `amount_paid_kes`, and marks `funds_counted = TRUE`; repeat approvals are rejected. After commit, the API sends a guest confirmation email with property arrival details or activity schedules and coordinator contact information. The API response reports `emailSent` and `emailMessage`; a mail delivery failure does not undo an approval or counted payment. The Overview and Payouts screens show current net booking funds received.
- `PATCH /api/admin/bookings/:id/status` updates status and optional booking/activity dates and times. `POST /api/admin/bookings/:id/payments` remains available for authorized integrations to record a deposit, full payment, balance payment, or refund transactionally. The Admin Bookings view captures received funds during approval and displays totals, balances, and read-only ledger history; it has no separate log-funds form.
- Admin write routes, including `POST /api/admin/commodities`, `PATCH /api/admin/commodities/:id`, `POST /api/admin/listings`, and tour/activity updates, require both admin verification flags.
- `POST /api/vendor/commodities` and `POST /api/vendor/listings` require both vendor verification flags.
- Verification status is persisted in PostgreSQL. Orders, line items, payment state, webhook event IDs, idempotency keys, and delivery coordinates are also persisted.

### Database source

All schema, constraints, indexes and seed data live in the single canonical file `server/db/database.sql`.
#   v i b r a n t c a l m n e s s  
 