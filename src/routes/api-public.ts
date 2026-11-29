import { Hono } from 'hono';
import type { Env } from '../types';
import {
  confirmOrderPaid,
  createCustomerAccount,
  createAtomicOrder,
  getCustomerAuthByEmail,
  getCustomerById,
  getCustomerPasses,
  getEventBySlug,
  getOrderDetails,
  listActiveCities,
  listLiveEvents,
} from '../lib/db';
import { hashPassword, verifyHmac, verifyPassword } from '../lib/crypto';
import { clearCustomerSessionCookie, getAuthenticatedCustomer, setCustomerSessionCookie } from '../lib/auth';
import { buildUpiLinks, isValidEmail, isValidUtr, normalizeIndianPhone } from '../lib/upi';

export const publicApiRoutes = new Hono<{ Bindings: Env }>();

publicApiRoutes.post('/customer-auth/register', async (c) => {
  let body: { email?: string; name?: string; password?: string };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const email = String(body.email ?? '').trim().toLowerCase();
  const name = String(body.name ?? '').trim();
  const password = String(body.password ?? '');
  if (!isValidEmail(email) || name.length < 2 || name.length > 80 || password.length < 10 || password.length > 128) {
    return c.json({ error: 'Enter a valid email, a name (2–80 characters), and a password (10–128 characters).' }, 400);
  }
  if (await getCustomerAuthByEmail(c.env.DB, email)) return c.json({ error: 'An account with this email already exists. Sign in instead.' }, 409);
  try {
    const account = await createCustomerAccount(c.env.DB, { email, name, password_hash: await hashPassword(password) });
    await setCustomerSessionCookie(c, account);
    return c.json({ ok: true, customer: account }, 201);
  } catch {
    return c.json({ error: 'Could not create the account. Try signing in or use another email.' }, 409);
  }
});

publicApiRoutes.post('/customer-auth/login', async (c) => {
  let body: { email?: string; password?: string };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const account = isValidEmail(email) ? await getCustomerAuthByEmail(c.env.DB, email) : null;
  if (!account || !(await verifyPassword(password, account.password_hash))) {
    return c.json({ error: 'Email or password is incorrect.' }, 401);
  }
  const customer = await getCustomerById(c.env.DB, account.id);
  if (!customer) return c.json({ error: 'Account not found.' }, 401);
  await setCustomerSessionCookie(c, customer);
  return c.json({ ok: true, customer });
});

publicApiRoutes.post('/customer-auth/logout', (c) => {
  clearCustomerSessionCookie(c);
  return c.json({ ok: true });
});

publicApiRoutes.get('/customer-auth/me', async (c) => {
  const session = await getAuthenticatedCustomer(c);
  if (!session) return c.json({ authenticated: false }, 401);
  const customer = await getCustomerById(c.env.DB, session.sub);
  if (!customer) return c.json({ authenticated: false }, 401);
  return c.json({ authenticated: true, customer });
});

publicApiRoutes.get('/customer-auth/passes', async (c) => {
  const session = await getAuthenticatedCustomer(c);
  if (!session) return c.json({ error: 'Sign in to view your tickets.' }, 401);
  return c.json({ passes: await getCustomerPasses(c.env.DB, session.sub) });
});

publicApiRoutes.get('/events', async (c) => {
  const city = c.req.query('city');
  const q = c.req.query('q');
  const [events, cities] = await Promise.all([
    listLiveEvents(c.env.DB, city, q),
    listActiveCities(c.env.DB),
  ]);
  return c.json({ events, cities });
});

publicApiRoutes.get('/events/:slug', async (c) => {
  const slug = c.req.param('slug');
  const event = await getEventBySlug(c.env.DB, slug);
  if (!event) {
    return c.json({ error: 'Event not found' }, 404);
  }
  return c.json({ event });
});

publicApiRoutes.post('/orders', async (c) => {
  const customerSession = await getAuthenticatedCustomer(c);
  if (!customerSession) return c.json({ error: 'Sign in or create a customer account before booking.' }, 401);
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const eventId = String(body.eventId ?? '').trim();
  const tierId = String(body.tierId ?? '').trim();
  const buyerName = String(body.buyerName ?? '').trim();
  const rawPhone = String(body.buyerPhone ?? '').trim();
  const buyerEmail = String(body.buyerEmail ?? '').trim();

  if (!eventId || !tierId) {
    return c.json({ error: 'Missing eventId or tierId' }, 400);
  }
  if (buyerName.length < 2 || buyerName.length > 80) {
    return c.json({ error: 'Please enter your full name (2-80 characters).' }, 400);
  }
  const normalizedPhone = normalizeIndianPhone(rawPhone);
  if (!normalizedPhone) {
    return c.json({ error: 'Please enter a valid 10-digit Indian mobile number.' }, 400);
  }
  if (!isValidEmail(buyerEmail)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }

  const result = await createAtomicOrder(c.env.DB, {
    eventId,
    tierId,
    buyerName,
    buyerPhone: normalizedPhone,
    buyerEmail,
    customerId: customerSession.sub,
  });

  if (!result.ok) {
    const status = result.code === 'SOLD_OUT' ? 409 : result.code === 'DB_ERROR' ? 500 : 404;
    return c.json({ error: result.message, code: result.code }, status);
  }

  return c.json(
    {
      order: result.order,
      tier: result.tier,
      checkoutUrl: `/checkout/${result.order.id}`,
    },
    201,
  );
});

publicApiRoutes.get('/orders/:orderId/status', async (c) => {
  const orderId = c.req.param('orderId');
  const details = await getOrderDetails(c.env.DB, orderId);
  if (!details) {
    return c.json({ error: 'Order not found' }, 404);
  }

  const upiLinks = buildUpiLinks({
    upiId: details.organizer_upi_id || 'trybakaiti@okicici',
    payeeName: details.organizer_name,
    orderId: details.order.id,
    eventTitle: details.event.title,
    amount: details.order.amount,
  });

  return c.json({
    order: {
      id: details.order.id,
      amount: details.order.amount,
      payment_status: details.order.payment_status,
      utr_ref: details.order.utr_ref,
      qr_token: details.order.payment_status === 'PAID' ? details.order.qr_token : null,
      checked_in: details.order.checked_in === 1,
      buyer_name: details.order.buyer_name,
      buyer_phone: details.order.buyer_phone,
      created_at: details.order.created_at,
    },
    event: {
      id: details.event.id,
      slug: details.event.slug,
      title: details.event.title,
      city: details.event.city,
      venue: details.event.venue,
      event_date: details.event.event_date,
    },
    tier: {
      id: details.tier.id,
      name: details.tier.name,
      price: details.tier.price,
    },
    upi: upiLinks,
  });
});

publicApiRoutes.post('/orders/:orderId/verify-upi', async (c) => {
  const orderId = c.req.param('orderId');
  let body: { utrRef?: string; mode?: string } = {};
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  const mode = body.mode === 'demo' ? 'demo' : 'utr';
  let utrRef = String(body.utrRef ?? '').trim().toUpperCase();

  if (mode === 'demo') {
    if (c.env.ALLOW_DEMO_UPI_VERIFY !== 'true') {
      return c.json({ error: 'Demo verification is disabled in production.' }, 403);
    }
    utrRef = `UTR${Date.now().toString().slice(-9)}`;
  } else {
    if (!isValidUtr(utrRef)) {
      return c.json({ error: 'Enter a valid 12-digit UPI UTR / Reference number.' }, 400);
    }
    // Prevent UTR replay across orders
    const duplicate = await c.env.DB.prepare(
      `SELECT id FROM orders WHERE utr_ref = ?1 AND id != ?2`,
    )
      .bind(utrRef, orderId)
      .first<{ id: string }>();
    if (duplicate) {
      return c.json({ error: 'This UTR reference is already linked to another order.' }, 409);
    }
  }

  // When ALLOW_DEMO_UPI_VERIFY !== 'true' and mode === 'utr', store UTR for organizer/webhook review
  if (mode === 'utr' && c.env.ALLOW_DEMO_UPI_VERIFY !== 'true') {
    await c.env.DB.prepare(
      `UPDATE orders SET utr_ref = ?1 WHERE id = ?2 AND payment_status = 'PENDING'`,
    )
      .bind(utrRef, orderId)
      .run();

    return c.json(
      {
        status: 'PENDING_REVIEW',
        message: 'UTR recorded! Waiting for UPI settlement confirmation.',
      },
      202,
    );
  }

  const confirmed = await confirmOrderPaid(c.env.DB, c.env.SIGNING_SECRET, orderId, utrRef);
  if (!confirmed.ok) {
    const status = confirmed.code === 'NOT_FOUND' ? 404 : 409;
    return c.json({ error: confirmed.message }, status);
  }

  return c.json({
    status: 'PAID',
    order: confirmed.details.order,
    event: confirmed.details.event,
    tier: confirmed.details.tier,
  });
});

publicApiRoutes.post('/webhooks/upi', async (c) => {
  const secret = c.env.WEBHOOK_SECRET;
  if (!secret) {
    return c.json({ error: 'Webhook secret not configured' }, 500);
  }

  const rawBody = await c.req.text();
  const signature = c.req.header('x-trybakaiti-signature') || '';
  if (!signature || !(await verifyHmac(secret, rawBody, signature))) {
    return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  let payload: { orderId?: string; utrRef?: string; amount?: number };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  if (!payload.orderId || !payload.utrRef) {
    return c.json({ error: 'Missing orderId or utrRef' }, 400);
  }

  const existing = await getOrderDetails(c.env.DB, payload.orderId);
  if (!existing) {
    return c.json({ error: 'Order not found' }, 404);
  }
  if (typeof payload.amount === 'number' && Math.abs(payload.amount - existing.order.amount) > 0.01) {
    return c.json({ error: 'Amount mismatch' }, 400);
  }

  const confirmed = await confirmOrderPaid(
    c.env.DB,
    c.env.SIGNING_SECRET,
    payload.orderId,
    payload.utrRef,
  );
  if (!confirmed.ok) {
    return c.json({ error: confirmed.message }, 409);
  }
  return c.json({ ok: true, orderId: confirmed.details.order.id, qr_token: confirmed.details.order.qr_token });
});

