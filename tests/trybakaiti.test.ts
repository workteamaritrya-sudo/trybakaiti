import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import type { Env } from '../src/types';
import { createInMemoryD1, createInMemoryR2 } from './d1-shim';
import { generateQrToken, signHmac, verifyQrToken } from '../src/lib/crypto';
import { buildUpiLinks, normalizeIndianPhone } from '../src/lib/upi';

const schemaSql = readFileSync(join(process.cwd(), 'migrations', '0001_initial.sql'), 'utf8');
const seedSql = readFileSync(join(process.cwd(), 'migrations', '0002_seed.sql'), 'utf8');
const accountsSql = readFileSync(join(process.cwd(), 'migrations', '0003_accounts.sql'), 'utf8');

function makeEnv(): Env {
  const DB = createInMemoryD1();
  const BUCKET = createInMemoryR2();
  return {
    DB,
    BUCKET,
    PUBLIC_HOST: 'trybakaiti.in',
    ADMIN_HOST: 'admin.trybakaiti.in',
    SIGNING_SECRET: 'test-signing-secret-32-bytes-minimum',
    WEBHOOK_SECRET: 'test-webhook-secret-32-bytes-minimum',
    DEV_SHOW_OTP: 'true',
    ALLOW_DEMO_UPI_VERIFY: 'true',
  };
}

async function initDb(env: Env) {
  await env.DB.exec(schemaSql);
  await env.DB.exec(seedSql);
  await env.DB.exec(accountsSql);
}

describe('TryBakaiti Core & Edge Platform', () => {
  let env: Env;

  beforeEach(async () => {
    env = makeEnv();
    await initDb(env);
  });

  it('separates trybakaiti.in and admin.trybakaiti.in routes by hostname', async () => {
    // Public host serves discovery feed at /
    const pubHome = await app.request('https://trybakaiti.in/', {}, env);
    expect(pubHome.status).toBe(200);
    const pubHtml = await pubHome.text();
    expect(pubHtml).toContain('Midnight Baithak');

    // Public host redirects /dashboard to admin.trybakaiti.in
    const pubToAdmin = await app.request('https://trybakaiti.in/dashboard', {}, env);
    expect(pubToAdmin.status).toBe(302);
    expect(pubToAdmin.headers.get('location')).toBe('https://admin.trybakaiti.in/dashboard');

    // Admin host redirects / to /login when unauthenticated
    const adminHome = await app.request('https://admin.trybakaiti.in/', {}, env);
    expect(adminHome.status).toBe(302);
    expect(adminHome.headers.get('location')).toBe('/login');

    const adminLogin = await app.request('https://admin.trybakaiti.in/login', {}, env);
    const adminLoginHtml = await adminLogin.text();
    expect(adminLoginHtml).toContain('TRYBAKAITI FOR HOSTS');
    expect(adminLoginHtml).toContain('tb-host-login-form');
    expect(adminLoginHtml).toContain('tb-host-register-form');

    const customerLogin = await app.request('https://trybakaiti.in/login', {}, env);
    const customerLoginHtml = await customerLogin.text();
    expect(customerLoginHtml).toContain('tb-customer-login-form');
    expect(customerLoginHtml).toContain('tb-customer-register-form');

    // Admin host redirects /e/:slug to trybakaiti.in
    const adminToPub = await app.request('https://admin.trybakaiti.in/e/midnight-baithak-mumbai', {}, env);
    expect(adminToPub.status).toBe(302);
    expect(adminToPub.headers.get('location')).toBe('https://trybakaiti.in/e/midnight-baithak-mumbai');
  });

  it('prevents overselling under concurrent bookings via atomic SQL UPDATE', async () => {
    const signup = await app.request('https://trybakaiti.in/api/customer-auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Load Buyer', email: 'load-buyer@example.com', password: 'buyer-password-long' }),
    }, env);
    expect(signup.status).toBe(201);
    const customerCookie = signup.headers.get('set-cookie')?.split(';')[0] || '';

    // tier_blr_eb has total_qty=40, sold_qty=38 -> only 2 seats left!
    const requests = Array.from({ length: 5 }, (_, idx) =>
      app.request(
        'https://trybakaiti.in/api/orders',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: customerCookie },
          body: JSON.stringify({
            eventId: 'evt_blr_01',
            tierId: 'tier_blr_eb',
            buyerName: `Buyer ${idx}`,
            buyerPhone: `987654321${idx}`,
            buyerEmail: `buyer${idx}@example.com`,
          }),
        },
        env,
      ),
    );

    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(2);
    expect(statuses.filter((s) => s === 409)).toHaveLength(3);

    const tierRow = await env.DB.prepare('SELECT sold_qty, total_qty FROM ticket_tiers WHERE id = ?1')
      .bind('tier_blr_eb')
      .first<{ sold_qty: number; total_qty: number }>();
    expect(tierRow?.sold_qty).toBe(40);
    expect(tierRow?.total_qty).toBe(40);
  });

  it('requires a customer account before locking a ticket', async () => {
    const response = await app.request('https://trybakaiti.in/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: 'evt_blr_01', tierId: 'tier_blr_eb', buyerName: 'Guest Buyer', buyerPhone: '9876543210', buyerEmail: 'guest@example.com' }),
    }, env);
    expect(response.status).toBe(401);

    const eventResponse = await app.request('https://trybakaiti.in/e/indiranagar-comedy-chaos', {}, env);
    const eventHtml = await eventResponse.text();
    expect(eventHtml).toContain('Sign in or create an account');
    expect(eventHtml).not.toContain('id="tb-booking-form"');
  });

  it('keeps customer and host password accounts separate even when they share an email', async () => {
    const email = 'same-person@example.com';
    const customerResponse = await app.request('https://trybakaiti.in/api/customer-auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Same Person', email, password: 'a-strong-password-1' }),
    }, env);
    expect(customerResponse.status).toBe(201);
    const customerCookie = customerResponse.headers.get('set-cookie')?.split(';')[0] || '';
    expect(customerCookie).toContain('tb_customer_session=');

    const hostResponse = await app.request('https://admin.trybakaiti.in/api/auth/password/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Same Person Events', email, password: 'a-different-password-2' }),
    }, env);
    expect(hostResponse.status).toBe(201);
    const hostCookie = hostResponse.headers.get('set-cookie')?.split(';')[0] || '';
    expect(hostCookie).toContain('tb_session=');

    const customerWithHostCookie = await app.request('https://trybakaiti.in/api/customer-auth/me', {
      headers: { Cookie: hostCookie },
    }, env);
    const hostWithCustomerCookie = await app.request('https://admin.trybakaiti.in/api/auth/me', {
      headers: { Cookie: customerCookie },
    }, env);
    expect(customerWithHostCookie.status).toBe(401);
    expect(hostWithCustomerCookie.status).toBe(401);
  });

  it('runs full Organizer OTP -> R2 poster -> Event Create -> UPI Checkout -> QR Pass -> Atomic Gate Scan', async () => {
    // 1. Request OTP
    const otpReq = await app.request(
      'https://admin.trybakaiti.in/api/auth/request-otp',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'neworg@trybakaiti.in' }),
      },
      env,
    );
    expect(otpReq.status).toBe(200);
    const { devOtp } = (await otpReq.json()) as { devOtp: string };
    expect(devOtp).toMatch(/^\d{6}$/);

    // 2. Verify OTP and capture session cookie
    const otpVerify = await app.request(
      'https://admin.trybakaiti.in/api/auth/verify-otp',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'neworg@trybakaiti.in', code: devOtp, name: 'Indie Labs' }),
      },
      env,
    );
    expect(otpVerify.status).toBe(200);
    const cookie = otpVerify.headers.get('set-cookie')?.split(';')[0] || '';
    expect(cookie).toContain('tb_session=');

    // 3. Upload poster to R2 and read back via /media/*
    const form = new FormData();
    form.append('poster', new File([new Uint8Array([137, 80, 78, 71])], 'poster.png', { type: 'image/png' }));
    const uploadRes = await app.request(
      'https://admin.trybakaiti.in/api/admin/upload',
      { method: 'POST', headers: { Cookie: cookie }, body: form },
      env,
    );
    expect(uploadRes.status).toBe(201);
    const { url: posterUrl } = (await uploadRes.json()) as { url: string };
    const mediaRes = await app.request(`https://trybakaiti.in${posterUrl}`, {}, env);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get('content-type')).toBe('image/png');

    // 4. Create event in 60s
    const createRes = await app.request(
      'https://admin.trybakaiti.in/api/admin/events',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          title: 'Rooftop Jazz Night',
          city: 'Jaipur',
          venue: 'Bar Palladio Terrace',
          event_date: '2026-12-20T20:00',
          poster_url: posterUrl,
          upi_id: 'indielabs@okhdfcbank',
          tiers: [{ name: 'General', price: 899, total_qty: 50 }],
        }),
      },
      env,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      event: { id: string; slug: string; scanner_pin: string };
      tiers: Array<{ id: string }>;
    };

    // 5. Public discovery filtered by city Jaipur
    const feedRes = await app.request('https://trybakaiti.in/api/events?city=Jaipur', {}, env);
    const feed = (await feedRes.json()) as { events: Array<{ slug: string }> };
    expect(feed.events.some((e) => e.slug === created.event.slug)).toBe(true);

    // 6. Buyer registers, then books the ticket -> order is attached to this customer account
    const customerSignup = await app.request('https://trybakaiti.in/api/customer-auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Riya Verma', email: 'riya@example.com', password: 'a-strong-customer-password' }),
    }, env);
    expect(customerSignup.status).toBe(201);
    const customerCookie = customerSignup.headers.get('set-cookie')?.split(';')[0] || '';

    // Buyer books ticket -> locked ₹899 order
    const orderRes = await app.request(
      'https://trybakaiti.in/api/orders',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: customerCookie },
        body: JSON.stringify({
          eventId: created.event.id,
          tierId: created.tiers[0].id,
          buyerName: 'Riya Verma',
          buyerPhone: '+91 9811223344',
          buyerEmail: 'riya@example.com',
        }),
      },
      env,
    );
    expect(orderRes.status).toBe(201);
    const { order } = (await orderRes.json()) as { order: { id: string; amount: number } };
    expect(order.amount).toBe(899);

    // 7. Confirm payment via HMAC-signed UPI Webhook
    const webhookBody = JSON.stringify({
      orderId: order.id,
      utrRef: '432198765432',
      amount: 899,
    });
    const sig = await signHmac(env.WEBHOOK_SECRET!, webhookBody);
    const whRes = await app.request(
      'https://trybakaiti.in/api/webhooks/upi',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-trybakaiti-signature': sig },
        body: webhookBody,
      },
      env,
    );
    expect(whRes.status).toBe(200);
    const whData = (await whRes.json()) as { qr_token: string };
    expect(whData.qr_token.startsWith('TB1.')).toBe(true);

    // 8. Signed-in customer can only read tickets attached to their account
    const passesRes = await app.request('https://trybakaiti.in/api/customer-auth/passes', {
      headers: { Cookie: customerCookie },
    }, env);
    expect(passesRes.status).toBe(200);
    const passesData = (await passesRes.json()) as { passes: Array<{ order_id: string; qr_token: string }> };
    expect(passesData.passes).toHaveLength(1);
    expect(passesData.passes[0].order_id).toBe(order.id);

    // 9. Gate Crew unlocks scanner using Crew PIN
    const pinRes = await app.request(
      `https://admin.trybakaiti.in/api/scan/${created.event.id}/auth`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: created.event.scanner_pin }),
      },
      env,
    );
    expect(pinRes.status).toBe(200);
    const crewCookie = pinRes.headers.get('set-cookie')?.split(';')[0] || '';

    // 10. First gate scan -> GREEN VALID; Second scan -> RED ALREADY_SCANNED
    const scan1 = await app.request(
      `https://admin.trybakaiti.in/api/scan/${created.event.id}/verify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
        body: JSON.stringify({ qrToken: whData.qr_token }),
      },
      env,
    );
    expect(scan1.status).toBe(200);
    const s1 = (await scan1.json()) as { valid: boolean; status: string; buyer_name: string };
    expect(s1.valid).toBe(true);
    expect(s1.status).toBe('VALID');
    expect(s1.buyer_name).toBe('Riya Verma');

    const scan2 = await app.request(
      `https://admin.trybakaiti.in/api/scan/${created.event.id}/verify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
        body: JSON.stringify({ qrToken: whData.qr_token }),
      },
      env,
    );
    expect(scan2.status).toBe(409);
    const s2 = (await scan2.json()) as { valid: boolean; status: string };
    expect(s2.valid).toBe(false);
    expect(s2.status).toBe('ALREADY_SCANNED');

    // 11. Organizer CSV export includes checked-in attendee
    const csvRes = await app.request(
      `https://admin.trybakaiti.in/api/admin/events/${created.event.id}/attendees?format=csv`,
      { headers: { Cookie: cookie } },
      env,
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('Riya Verma');
    expect(csvText).toContain('432198765432');
    expect(csvText).toContain('YES');
  });

  it('rejects tampered cryptographic QR tokens and builds valid UPI intent URIs', async () => {
    const token = await generateQrToken(env.SIGNING_SECRET, 'TB-ABC12345', 'evt_mumbai_01');
    const valid = await verifyQrToken(env.SIGNING_SECRET, token, 'evt_mumbai_01');
    expect(valid.valid).toBe(true);

    const tampered = `${token.slice(0, -3)}XXX`;
    const bad = await verifyQrToken(env.SIGNING_SECRET, tampered, 'evt_mumbai_01');
    expect(bad.valid).toBe(false);

    expect(normalizeIndianPhone('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianPhone('12345')).toBeNull();

    const upi = buildUpiLinks({
      upiId: 'trybakaiti@okicici',
      payeeName: 'Bakaiti Collective',
      orderId: 'TB-XYZ999',
      eventTitle: 'Midnight Baithak',
      amount: 799,
    });
    expect(upi.upiUri).toContain('upi://pay?');
    expect(upi.upiUri).toContain('am=799.00');
    expect(upi.gpayUri).toContain('tez://upi/pay?');
    expect(upi.phonepeUri).toContain('phonepe://pay?');
    expect(upi.paytmUri).toContain('paytmmp://pay?');
  });
});
