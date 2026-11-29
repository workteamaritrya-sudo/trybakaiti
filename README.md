# TryBakaiti

High-scale, mobile-first Indian event ticketing platform built for **Cloudflare Workers** (`[assets]`) and **Cloudflare D1 (SQLite)**. Event posters use public HTTPS image URLs or the built-in default poster; no object-storage bucket is required.

## Architecture & Routing

Hostname-based separation in `src/index.tsx`:

1. **Public User App (`trybakaiti.in`)**
   - `/` — Dark-mode, city-filterable event discovery feed (`src/views/public.tsx`, `public/assets/public.js`).
   - `/e/[slug]` — Event detail page with live seat counter polling, ticket tier selector, and buyer booking form.
   - `/checkout/[orderId]` — Locked payable amount, GPay / PhonePe / Paytm UPI deep-links, Dynamic UPI QR modal, `visibilitychange` auto-verification listener, 12-digit UTR verification, and cryptographic QR pass + PNG ticket download.
   - `/my-passes` — 10-digit mobile number lookup to view and download generated QR passes.

2. **Organizer Admin Portal (`admin.trybakaiti.in`)**
   - `/login` — Passwordless 6-digit Email OTP login (`src/lib/auth.ts`).
   - `/dashboard` — Organizer metrics (events, tickets sold, gross revenue, live check-ins).
   - `/create` — 60-second single-page event creator with optional public HTTPS poster URL, dynamic ticket tiers, and Organizer UPI ID.
   - `/event/[id]/attendees` — Real-time searchable attendee table, UTR approval, Crew PIN management, and 1-click CSV export.
   - `/scan/[eventId]` — Mobile camera QR gate scanner (`BarcodeDetector` + `jsQR` fallback) with Crew PIN unlock, sub-200ms atomic D1 check-in, and full-screen GREEN/RED flash + audio/haptic feedback.

*(On `localhost` or `*.workers.dev`, both public and admin routes work on the same host for easy local testing.)*

## Database & Atomic Guarantees

Schema in `migrations/0001_initial.sql` (`organizers`, `events`, `ticket_tiers`, `orders`, `otp_codes`):
- **Zero overselling**: `UPDATE ticket_tiers SET sold_qty = sold_qty + 1 WHERE id = ?1 AND event_id = ?2 AND sold_qty < total_qty RETURNING ...`
- **Expired hold reclamation**: Cron trigger (`*/5 * * * *`) releases `PENDING` orders older than 15 minutes and decrements `sold_qty`.
- **Sub-200ms atomic gate check-in**: In-memory HMAC-SHA256 verification (`TB1.<orderId>.<eventId>.<nonce>.<sig>`) followed by `UPDATE orders SET checked_in = 1, checked_in_at = ?1 WHERE qr_token = ?2 AND event_id = ?3 AND payment_status = 'PAID' AND checked_in = 0 RETURNING ...`

## Local Development

```bash
npm install
npm run db:migrate:local
npm run dev
```

Customer accounts use `/login` on `trybakaiti.in`; host accounts use `/login` on `admin.trybakaiti.in`. They are stored separately, so the same email can register once in each portal with independent passwords. Ticket reservations require a customer account and paid tickets appear under `/account`. Existing hosts can continue using the email-code sign-in while they move to passwords.

Migration `0003_accounts.sql` adds customer and host password credentials; `0004_remove_demo_events.sql` removes the original sample listings so the live storefront starts empty.

## Production Deployment (Cloudflare)

1. Create the D1 database and update `database_id` in `wrangler.toml`:
   ```bash
   npx wrangler d1 create trybakaiti-ticketing-db
   npx wrangler r2 bucket create trybakaiti-media
   ```
2. Set production secrets:
   ```bash
   npx wrangler secret put SIGNING_SECRET
   npx wrangler secret put WEBHOOK_SECRET
   npx wrangler secret put RESEND_API_KEY
   ```
   The production config keeps development OTP disclosure and demo payment verification disabled. Keep `SIGNING_SECRET`, `WEBHOOK_SECRET`, and `RESEND_API_KEY` as Cloudflare secrets, never as checked-in variables.
3. Apply remote migrations & deploy:
   ```bash
   npm run db:migrate:remote
   npm run deploy
   ```
4. Attach custom domains `trybakaiti.in` and `admin.trybakaiti.in` to the Worker in Cloudflare Dashboard.
