# I GO LIE FOR YOU

A global virtual-number rental marketplace foundation. The current release is an early-stage scaffold: the storefront and read-only inventory API are implemented; authentication, payment verification, supplier ordering, SMS delivery, and production operations remain to be completed and independently tested.

## Current safety defaults
- `QUACKR_MOCK_MODE=true` by default. Mock inventory is explicitly marked and returns zero stock.
- No payment is collected.
- The order endpoint creates a pending demo record only; it never purchases or reserves a number.
- Quackr credentials are server-side only.

## Requirements
- Node.js 20+
- PostgreSQL for database-backed features (not required to start the current read-only storefront)

## Run locally
1. Copy `.env.example` to `.env`.
2. Run `npm install`.
3. Run `npm run dev`.
4. Open http://localhost:3000.

For Prisma: configure `DATABASE_URL`, then run `npx prisma generate` and `npx prisma migrate dev --name init`.

## Quackr
Set `QUACKR_MOCK_MODE=false` and `QUACKR_API_KEY` only after verifying the current supplier documentation and credentials. The adapter currently implements the documented read-only `GET /balance` and `GET /inventory` calls. No purchase endpoint has been inferred or invented. Do not expose the API key to the browser or commit it.

## API
- `GET /api/health`
- `GET /api/inventory?locale=US&duration=oneMonth&carrier=US4&instant=true`
- `POST /api/orders/demo` — creates a non-payable demo order and clearly marks it as not purchased.

## Before production
Implement and test user authentication, authorization, verified payment webhooks/manual-transfer reconciliation, idempotent supplier order placement using the actual Quackr purchase workflow, rental lifecycle and SMS polling/webhooks, admin audit logs, fraud/abuse controls, email notifications, monitoring, backups, migrations, and deployment secrets. Add legal/compliance review for the jurisdictions and use cases served. Never advertise a rental as available or active until the supplier confirms it.
