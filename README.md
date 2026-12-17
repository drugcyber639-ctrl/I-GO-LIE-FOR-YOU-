# I GO LIE FOR YOU

Global virtual-number rental marketplace foundation. This branch adds server-managed customer authentication and role-protected dashboard APIs while retaining Quackr read-only inventory integration and mock mode.

## Security and current scope
- Argon2id password hashing; email normalized to lowercase.
- PostgreSQL-backed Express sessions with HttpOnly, SameSite=Lax cookies; Secure cookies in production.
- Session ID regenerated at login; logout destroys the server-side session.
- Session-bound CSRF tokens required for state-changing API requests.
- Registration and login rate limits.
- Backend customer/admin authorization and account-disable checks.
- Supplier balance is restricted to active administrators.
- Session rows carry an indexed user ID, so disabling an account revokes its sessions without scanning the entire session table.
- Unknown-account login attempts still perform an Argon2id verification to reduce timing-based account enumeration.
- Public registration always creates CUSTOMER. Admin provisioning is manual.
- Quackr remains server-side; mock mode remains enabled by default. No payment or supplier purchase is implemented.

## Setup
Requires Node.js 20+ and PostgreSQL.
1. Copy .env.example to .env.
2. Set DATABASE_URL.
3. Set SESSION_SECRET to at least 32 random characters (generate using openssl rand -base64 48).
4. Run npm install.
5. Run npm install (this installs the Prisma CLI needed by the release migration command).
6. Run npm run db:generate.
7. Run npm run db:migrate.
8. Run npm start, or npm run dev.

The baseline migration creates the original marketplace tables with guarded CREATE statements, so it can initialize an empty database and safely establish migration history on a database that already has those tables. The later authentication and session-ownership migrations then add their changes. Back up any existing database before its first migration run. Never use prisma migrate reset on data you need to keep.

## Authentication routes
- POST /api/auth/register — fullName, email, password, confirmPassword.
- POST /api/auth/login — email and password.
- POST /api/auth/logout — requires x-csrf-token.
- GET /api/auth/me — authenticated profile.
- GET /api/csrf — obtains session-bound CSRF token.
- GET /api/customer/dashboard — authenticated customer's own orders and rentals.
- GET /api/admin/dashboard — ADMIN only; live database counts.
- GET /api/admin/customers — ADMIN only.
- PATCH /api/admin/customers/:id/status — ADMIN only; body status ACTIVE or DISABLED and CSRF token.

For POST, PATCH, PUT and DELETE requests, fetch /api/csrf first and send the returned token in x-csrf-token. Keep browser cookies enabled.

## Initial administrator provisioning
There is no public admin registration or role-assignment endpoint. After creating an account, a trusted operator may promote the verified owner through a restricted database administration channel:
UPDATE "User" SET "role" = 'ADMIN' WHERE "email" = 'verified-owner@example.com';
Never expose this operation to public application requests.

## Production deployment
Set NODE_ENV=production, DATABASE_URL and a unique SESSION_SECRET in the platform secret manager. Terminate TLS at a trusted reverse proxy; the application trusts one proxy hop in production. Ensure the proxy overwrites forwarded headers. Use HTTPS and restrict database network access. Keep QUACKR_MOCK_MODE=true until supplier credentials and official workflows are separately reviewed and tested. Apply migrations as a release step with npm run db:migrate. The Prisma CLI is retained in the production dependency set so the documented migration command is available in the runtime image.

## Known limitations
Email verification, password reset/change, MFA, self-service profile editing, admin role-management UI, payment verification, supplier purchases, SMS delivery and audit trail are not implemented. The demo order endpoint remains non-persistent and non-payable. Automated integration tests require a disposable PostgreSQL database; do not point tests at production.
