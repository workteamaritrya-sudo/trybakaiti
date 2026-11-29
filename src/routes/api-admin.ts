import { Hono } from 'hono';
import type { Env } from '../types';
import {
  clearOrganizerSessionCookie,
  getAuthenticatedOrganizer,
  isAuthorizedScanner,
  requestEmailOtp,
  setCrewSessionCookie,
  setOrganizerSessionCookie,
  verifyEmailOtp,
} from '../lib/auth';
import {
  atomicCheckIn,
  confirmOrderPaid,
  createEventWithTiers,
  getEventAttendees,
  getEventById,
  getOrganizerById,
  getHostPasswordByEmail,
  createHostPasswordAccount,
  getOrganizerDashboard,
  rotateEventScannerPin,
} from '../lib/db';
import { generateId, hashPassword, verifyPassword } from '../lib/crypto';
import { isValidEmail, isValidUpiId } from '../lib/upi';

export const adminApiRoutes = new Hono<{ Bindings: Env }>();

// --- Auth Endpoints ---

adminApiRoutes.post('/auth/password/register', async (c) => {
  let body: { email?: string; name?: string; password?: string };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const email = String(body.email ?? '').trim().toLowerCase();
  const name = String(body.name ?? '').trim();
  const password = String(body.password ?? '');
  if (!isValidEmail(email) || name.length < 2 || name.length > 80 || password.length < 10 || password.length > 128) {
    return c.json({ error: 'Enter a valid email, a name (2–80 characters), and a password (10–128 characters).' }, 400);
  }
  try {
    const organizer = await createHostPasswordAccount(c.env.DB, { email, name, password_hash: await hashPassword(password) });
    await setOrganizerSessionCookie(c, organizer);
    return c.json({ ok: true, organizer }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'HOST_EMAIL_EXISTS') {
      return c.json({ error: 'A host account already uses this email. Sign in with your existing method.' }, 409);
    }
    return c.json({ error: 'Could not create host account. Try signing in or use another email.' }, 409);
  }
});

adminApiRoutes.post('/auth/password/login', async (c) => {
  let body: { email?: string; password?: string };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const account = isValidEmail(email) ? await getHostPasswordByEmail(c.env.DB, email) : null;
  if (!account || !(await verifyPassword(password, account.password_hash))) {
    return c.json({ error: 'Email or password is incorrect.' }, 401);
  }
  await setOrganizerSessionCookie(c, account.organizer);
  return c.json({ ok: true, organizer: account.organizer });
});

adminApiRoutes.post('/auth/request-otp', async (c) => {
  let body: { email?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }

  const result = await requestEmailOtp(c.env, email);
  return c.json({
    ok: true,
    message: `6-digit OTP sent to ${email}`,
    ...(result.devOtp ? { devOtp: result.devOtp } : {}),
  });
});

adminApiRoutes.post('/auth/verify-otp', async (c) => {
  let body: { email?: string; code?: string; name?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const code = String(body.code ?? '').trim();
  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return c.json({ error: 'Enter a valid email and 6-digit OTP code.' }, 400);
  }

  const result = await verifyEmailOtp(c.env, email, code, body.name);
  if (!result.ok) {
    return c.json({ error: result.message }, 401);
  }

  await setOrganizerSessionCookie(c, result.organizer);
  return c.json({ ok: true, organizer: result.organizer });
});

adminApiRoutes.post('/auth/logout', (c) => {
  clearOrganizerSessionCookie(c);
  return c.json({ ok: true });
});

adminApiRoutes.get('/auth/me', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ authenticated: false }, 401);
  const organizer = await getOrganizerById(c.env.DB, sess.sub);
  return c.json({ authenticated: true, organizer });
});

// --- Protected Organizer Endpoints ---

adminApiRoutes.get('/admin/dashboard', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);
  const dashboard = await getOrganizerDashboard(c.env.DB, sess.sub);
  return c.json(dashboard);
});

adminApiRoutes.post('/admin/upload', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);

  if (!c.env.BUCKET) {
    return c.json({ error: 'File uploads are disabled. Use a public HTTPS poster URL instead.' }, 503);
  }

  const formData = await c.req.formData();
  const file = formData.get('poster');
  if (!(file instanceof File)) {
    return c.json({ error: 'No poster file uploaded under field "poster".' }, 400);
  }

  const allowedTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const ext = allowedTypes[file.type];
  if (!ext) {
    return c.json({ error: 'Only JPG, PNG, or WebP posters are supported.' }, 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    return c.json({ error: 'Poster image must be under 5MB.' }, 400);
  }

  const key = `posters/${sess.sub}/${generateId('img')}.${ext}`;
  const buffer = await file.arrayBuffer();
  await c.env.BUCKET.put(key, buffer, {
    httpMetadata: {
      contentType: file.type,
    },
  });

  return c.json({ ok: true, key, url: `/media/${key}` }, 201);
});

adminApiRoutes.post('/admin/events', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);

  let body: {
    title?: string;
    city?: string;
    venue?: string;
    event_date?: string;
    poster_url?: string;
    upi_id?: string;
    organizer_name?: string;
    tiers?: Array<{ name?: string; price?: number; total_qty?: number }>;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const title = String(body.title ?? '').trim();
  const city = String(body.city ?? '').trim();
  const venue = String(body.venue ?? '').trim();
  const eventDate = String(body.event_date ?? '').trim();
  const upiId = String(body.upi_id ?? '').trim();
  const posterUrl = String(body.poster_url ?? '').trim();

  if (title.length < 3 || city.length < 2 || venue.length < 3 || !eventDate) {
    return c.json({ error: 'Title, City, Date/Time, and Venue are required.' }, 400);
  }
  if (!isValidUpiId(upiId)) {
    return c.json({ error: 'Enter a valid Organizer UPI ID (e.g. name@okicici).' }, 400);
  }
  if (posterUrl && !posterUrl.startsWith('/media/preset/') && !/^https:\/\//i.test(posterUrl)) {
    return c.json({ error: 'Poster URL must start with https:// or use a built-in preset.' }, 400);
  }

  const rawTiers = Array.isArray(body.tiers) ? body.tiers : [];
  const validTiers = rawTiers
    .map((t) => ({
      name: String(t.name ?? '').trim(),
      price: Number(t.price ?? 0),
      total_qty: Math.floor(Number(t.total_qty ?? 0)),
    }))
    .filter((t) => t.name.length > 0 && Number.isFinite(t.price) && t.price >= 0 && t.total_qty > 0);

  if (validTiers.length === 0) {
    return c.json({ error: 'Add at least one ticket tier with quantity > 0.' }, 400);
  }

  const created = await createEventWithTiers(c.env.DB, sess.sub, {
    title,
    city,
    venue,
    event_date: eventDate,
    poster_url: posterUrl,
    upi_id: upiId,
    organizer_name: body.organizer_name,
    tiers: validTiers,
  });

  const publicOrigin = c.env.PUBLIC_HOST ? `https://${c.env.PUBLIC_HOST}` : '';
  return c.json(
    {
      ok: true,
      event: created.event,
      tiers: created.tiers,
      livePath: `/e/${created.event.slug}`,
      liveUrl: publicOrigin ? `${publicOrigin}/e/${created.event.slug}` : `/e/${created.event.slug}`,
    },
    201,
  );
});

adminApiRoutes.get('/admin/events/:id/attendees', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);

  const eventId = c.req.param('id');
  const search = c.req.query('q');
  const status = c.req.query('status');
  const format = c.req.query('format');

  const data = await getEventAttendees(c.env.DB, eventId, sess.sub, search, status);
  if (!data) {
    return c.json({ error: 'Event not found or access denied' }, 404);
  }

  if (format === 'csv') {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Order ID',
      'Buyer Name',
      'Phone',
      'Email',
      'Tier',
      'Amount (INR)',
      'Payment Status',
      'UTR Ref',
      'Checked In',
      'Checked In At',
      'Booked At',
    ].join(',');
    const lines = data.attendees.map((a) =>
      [
        a.id,
        a.buyer_name,
        a.buyer_phone,
        a.buyer_email,
        a.tier_name,
        a.amount,
        a.payment_status,
        a.utr_ref ?? '',
        a.checked_in ? 'YES' : 'NO',
        a.checked_in_at ?? '',
        a.created_at,
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [header, ...lines].join('\n');
    return c.body(csv, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${data.event.slug}-attendees.csv"`,
    });
  }

  return c.json(data);
});

adminApiRoutes.post('/admin/events/:id/orders/:orderId/approve', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);

  const eventId = c.req.param('id');
  const orderId = c.req.param('orderId');
  const event = await getEventById(c.env.DB, eventId);
  if (!event || event.organizer_id !== sess.sub) {
    return c.json({ error: 'Event not found' }, 404);
  }

  let body: { utrRef?: string } = {};
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  const res = await confirmOrderPaid(
    c.env.DB,
    c.env.SIGNING_SECRET,
    orderId,
    body.utrRef || `HOST-VERIFIED-${Date.now().toString().slice(-6)}`,
  );
  if (!res.ok) {
    return c.json({ error: res.message }, 409);
  }
  return c.json({ ok: true, order: res.details.order });
});

adminApiRoutes.post('/admin/events/:id/rotate-pin', async (c) => {
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.json({ error: 'Unauthorized' }, 401);

  const eventId = c.req.param('id');
  const pin = await rotateEventScannerPin(c.env.DB, eventId, sess.sub);
  if (!pin) {
    return c.json({ error: 'Event not found' }, 404);
  }
  return c.json({ ok: true, scanner_pin: pin });
});

// --- Gate Crew Scanner Endpoints ---

adminApiRoutes.post('/scan/:eventId/auth', async (c) => {
  const eventId = c.req.param('eventId');
  let body: { pin?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  const pin = String(body.pin ?? '').trim();
  const event = await getEventById(c.env.DB, eventId);
  if (!event) {
    return c.json({ error: 'Event not found' }, 404);
  }
  if (!pin || pin !== event.scanner_pin) {
    return c.json({ error: 'Invalid Crew PIN' }, 401);
  }

  await setCrewSessionCookie(c, eventId);
  return c.json({ ok: true, eventTitle: event.title });
});

adminApiRoutes.post('/scan/:eventId/verify', async (c) => {
  const startedAt = Date.now();
  const eventId = c.req.param('eventId');

  const authorized = await isAuthorizedScanner(c, eventId);
  if (!authorized) {
    return c.json({ error: 'Scanner unauthorized. Enter Crew PIN.' }, 401);
  }

  let body: { qrToken?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  const qrToken = String(body.qrToken ?? '').trim();
  if (!qrToken) {
    return c.json({ valid: false, status: 'INVALID', message: 'Empty QR token' }, 400);
  }

  const result = await atomicCheckIn(c.env.DB, c.env.SIGNING_SECRET, eventId, qrToken);
  const latencyMs = Date.now() - startedAt;

  return c.json({ ...result, latencyMs }, result.valid ? 200 : 409);
});
