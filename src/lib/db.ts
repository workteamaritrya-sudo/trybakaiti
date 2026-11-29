import {
  generateId,
  generateOrderId,
  generatePin,
  generateQrToken,
  slugify,
  verifyQrToken,
} from './crypto';
import type {
  AttendeeRow,
  EventDetail,
  EventRecord,
  EventSummary,
  CustomerAccount,
  OrderRecord,
  Organizer,
  OrganizerEventStats,
  TicketTier,
} from '../types';

export async function listActiveCities(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(`SELECT DISTINCT city FROM events WHERE status = 'LIVE' ORDER BY city ASC`)
    .all<{ city: string }>();
  return results.map((r) => r.city);
}

export async function listLiveEvents(
  db: D1Database,
  city?: string,
  search?: string,
): Promise<EventSummary[]> {
  const clauses = [`e.status = 'LIVE'`];
  const params: unknown[] = [];

  if (city && city.toLowerCase() !== 'all') {
    clauses.push(`LOWER(e.city) = LOWER(?)`);
    params.push(city.trim());
  }
  if (search && search.trim()) {
    clauses.push(`(LOWER(e.title) LIKE LOWER(?) OR LOWER(e.venue) LIKE LOWER(?) OR LOWER(e.city) LIKE LOWER(?))`);
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }

  const sql = `
    SELECT
      e.*,
      COALESCE(MIN(t.price), 0) AS min_price,
      COALESCE(SUM(t.total_qty), 0) AS total_capacity,
      COALESCE(SUM(t.sold_qty), 0) AS total_sold,
      COALESCE(SUM(t.total_qty - t.sold_qty), 0) AS seats_left
    FROM events e
    LEFT JOIN ticket_tiers t ON t.event_id = e.id
    WHERE ${clauses.join(' AND ')}
    GROUP BY e.id
    ORDER BY e.event_date ASC
  `;

  const { results } = await db.prepare(sql).bind(...params).all<EventSummary>();
  return results;
}

export async function getEventBySlug(db: D1Database, slug: string): Promise<EventDetail | null> {
  const eventRow = await db
    .prepare(
      `SELECT e.*, o.name AS organizer_name, o.upi_id AS organizer_upi_id
       FROM events e
       JOIN organizers o ON o.id = e.organizer_id
       WHERE e.slug = ?1 AND e.status = 'LIVE'`,
    )
    .bind(slug)
    .first<EventRecord & { organizer_name: string; organizer_upi_id: string }>();

  if (!eventRow) return null;

  const { results: tiers } = await db
    .prepare(`SELECT * FROM ticket_tiers WHERE event_id = ?1 ORDER BY price ASC`)
    .bind(eventRow.id)
    .all<TicketTier>();

  const total_capacity = tiers.reduce((acc, t) => acc + t.total_qty, 0);
  const total_sold = tiers.reduce((acc, t) => acc + t.sold_qty, 0);

  return {
    ...eventRow,
    tiers,
    total_capacity,
    total_sold,
    seats_left: Math.max(0, total_capacity - total_sold),
  };
}

export async function getEventById(db: D1Database, eventId: string): Promise<EventRecord | null> {
  return await db.prepare(`SELECT * FROM events WHERE id = ?1`).bind(eventId).first<EventRecord>();
}

export type CreateOrderResult =
  | { ok: true; order: OrderRecord; tier: TicketTier }
  | { ok: false; code: 'EVENT_NOT_FOUND' | 'TIER_NOT_FOUND' | 'SOLD_OUT' | 'DB_ERROR'; message: string };

export async function createAtomicOrder(
  db: D1Database,
  input: {
    eventId: string;
    tierId: string;
    buyerName: string;
    buyerPhone: string;
    buyerEmail: string;
    customerId?: string;
  },
): Promise<CreateOrderResult> {
  const event = await db
    .prepare(`SELECT id, status FROM events WHERE id = ?1`)
    .bind(input.eventId)
    .first<{ id: string; status: string }>();

  if (!event || event.status !== 'LIVE') {
    return { ok: false, code: 'EVENT_NOT_FOUND', message: 'Event is not active for booking.' };
  }

  // Atomic seat lock: guarantees zero overselling even under high concurrency
  const updatedTier = await db
    .prepare(
      `UPDATE ticket_tiers
       SET sold_qty = sold_qty + 1
       WHERE id = ?1 AND event_id = ?2 AND sold_qty < total_qty
       RETURNING id, event_id, name, price, total_qty, sold_qty`,
    )
    .bind(input.tierId, input.eventId)
    .first<TicketTier>();

  if (!updatedTier) {
    const exists = await db
      .prepare(`SELECT id FROM ticket_tiers WHERE id = ?1 AND event_id = ?2`)
      .bind(input.tierId, input.eventId)
      .first<{ id: string }>();
    if (!exists) {
      return { ok: false, code: 'TIER_NOT_FOUND', message: 'Selected ticket tier not found.' };
    }
    return { ok: false, code: 'SOLD_OUT', message: 'Sorry, this ticket tier just sold out!' };
  }

  const orderId = generateOrderId();
  const createdAt = new Date().toISOString();

  try {
    await db
      .prepare(
        `INSERT INTO orders (
          id, event_id, tier_id, buyer_name, buyer_phone, buyer_email,
          amount, payment_status, created_at, customer_id
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'PENDING', ?8, ?9)`,
      )
      .bind(
        orderId,
        input.eventId,
        updatedTier.id,
        input.buyerName.trim(),
        input.buyerPhone.trim(),
        input.buyerEmail.trim().toLowerCase(),
        updatedTier.price,
        createdAt,
        input.customerId ?? null,
      )
      .run();

    const order: OrderRecord = {
      id: orderId,
      event_id: input.eventId,
      tier_id: updatedTier.id,
      buyer_name: input.buyerName.trim(),
      buyer_phone: input.buyerPhone.trim(),
      buyer_email: input.buyerEmail.trim().toLowerCase(),
      amount: updatedTier.price,
      payment_status: 'PENDING',
      utr_ref: null,
      qr_token: null,
      checked_in: 0,
      checked_in_at: null,
      created_at: createdAt,
    };

    return { ok: true, order, tier: updatedTier };
  } catch (err) {
    // Compensate inventory if order insert failed
    await db
      .prepare(`UPDATE ticket_tiers SET sold_qty = MAX(0, sold_qty - 1) WHERE id = ?1`)
      .bind(updatedTier.id)
      .run();
    return {
      ok: false,
      code: 'DB_ERROR',
      message: err instanceof Error ? err.message : 'Failed to create order.',
    };
  }
}

export interface OrderDetailsView {
  order: OrderRecord;
  event: EventRecord;
  tier: TicketTier;
  organizer_name: string;
  organizer_upi_id: string;
}

export async function getOrderDetails(db: D1Database, orderId: string): Promise<OrderDetailsView | null> {
  const row = await db
    .prepare(
      `SELECT
        o.id AS o_id, o.event_id AS o_event_id, o.tier_id AS o_tier_id,
        o.buyer_name AS o_buyer_name, o.buyer_phone AS o_buyer_phone, o.buyer_email AS o_buyer_email,
        o.amount AS o_amount, o.payment_status AS o_payment_status, o.utr_ref AS o_utr_ref,
        o.qr_token AS o_qr_token, o.checked_in AS o_checked_in, o.checked_in_at AS o_checked_in_at,
        o.created_at AS o_created_at,
        e.id AS e_id, e.organizer_id AS e_organizer_id, e.slug AS e_slug, e.title AS e_title,
        e.city AS e_city, e.venue AS e_venue, e.event_date AS e_event_date,
        e.poster_url AS e_poster_url, e.status AS e_status, e.scanner_pin AS e_scanner_pin,
        e.created_at AS e_created_at,
        t.id AS t_id, t.event_id AS t_event_id, t.name AS t_name, t.price AS t_price,
        t.total_qty AS t_total_qty, t.sold_qty AS t_sold_qty,
        org.name AS organizer_name, org.upi_id AS organizer_upi_id
      FROM orders o
      JOIN events e ON e.id = o.event_id
      JOIN ticket_tiers t ON t.id = o.tier_id
      JOIN organizers org ON org.id = e.organizer_id
      WHERE o.id = ?1`,
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!row) return null;

  return {
    order: {
      id: row.o_id as string,
      event_id: row.o_event_id as string,
      tier_id: row.o_tier_id as string,
      buyer_name: row.o_buyer_name as string,
      buyer_phone: row.o_buyer_phone as string,
      buyer_email: row.o_buyer_email as string,
      amount: Number(row.o_amount),
      payment_status: row.o_payment_status as OrderRecord['payment_status'],
      utr_ref: (row.o_utr_ref as string | null) ?? null,
      qr_token: (row.o_qr_token as string | null) ?? null,
      checked_in: Number(row.o_checked_in),
      checked_in_at: (row.o_checked_in_at as string | null) ?? null,
      created_at: row.o_created_at as string,
    },
    event: {
      id: row.e_id as string,
      organizer_id: row.e_organizer_id as string,
      slug: row.e_slug as string,
      title: row.e_title as string,
      city: row.e_city as string,
      venue: row.e_venue as string,
      event_date: row.e_event_date as string,
      poster_url: row.e_poster_url as string,
      status: row.e_status as EventRecord['status'],
      scanner_pin: row.e_scanner_pin as string,
      created_at: row.e_created_at as string,
    },
    tier: {
      id: row.t_id as string,
      event_id: row.t_event_id as string,
      name: row.t_name as string,
      price: Number(row.t_price),
      total_qty: Number(row.t_total_qty),
      sold_qty: Number(row.t_sold_qty),
    },
    organizer_name: row.organizer_name as string,
    organizer_upi_id: row.organizer_upi_id as string,
  };
}

export async function confirmOrderPaid(
  db: D1Database,
  signingSecret: string,
  orderId: string,
  utrRef: string,
): Promise<{ ok: true; details: OrderDetailsView } | { ok: false; code: string; message: string }> {
  const existing = await getOrderDetails(db, orderId);
  if (!existing) {
    return { ok: false, code: 'NOT_FOUND', message: 'Order not found.' };
  }

  if (existing.order.payment_status === 'PAID' && existing.order.qr_token) {
    return { ok: true, details: existing };
  }

  if (existing.order.payment_status === 'EXPIRED' || existing.order.payment_status === 'FAILED') {
    return { ok: false, code: 'ORDER_EXPIRED', message: 'Order reservation expired. Please book again.' };
  }

  const qrToken = await generateQrToken(signingSecret, existing.order.id, existing.order.event_id);

  const updated = await db
    .prepare(
      `UPDATE orders
       SET payment_status = 'PAID', utr_ref = ?1, qr_token = ?2
       WHERE id = ?3 AND payment_status = 'PENDING'
       RETURNING id`,
    )
    .bind(utrRef.trim().toUpperCase(), qrToken, orderId)
    .first<{ id: string }>();

  if (!updated) {
    const refreshed = await getOrderDetails(db, orderId);
    if (refreshed && refreshed.order.payment_status === 'PAID') {
      return { ok: true, details: refreshed };
    }
    return { ok: false, code: 'CONFLICT', message: 'Unable to confirm payment.' };
  }

  const finalDetails = await getOrderDetails(db, orderId);
  if (!finalDetails) {
    return { ok: false, code: 'NOT_FOUND', message: 'Order vanished after confirmation.' };
  }
  return { ok: true, details: finalDetails };
}

export async function releaseExpiredPendingOrders(db: D1Database, ttlMinutes = 15): Promise<number> {
  const cutoff = new Date(Date.now() - ttlMinutes * 60 * 1000).toISOString();
  const { results: expired } = await db
    .prepare(
      `SELECT id, tier_id FROM orders
       WHERE payment_status = 'PENDING' AND created_at < ?1
       LIMIT 100`,
    )
    .bind(cutoff)
    .all<{ id: string; tier_id: string }>();

  if (expired.length === 0) return 0;

  let released = 0;
  for (const row of expired) {
    const res = await db
      .prepare(
        `UPDATE orders SET payment_status = 'EXPIRED'
         WHERE id = ?1 AND payment_status = 'PENDING'
         RETURNING id`,
      )
      .bind(row.id)
      .first<{ id: string }>();

    if (res) {
      await db
        .prepare(`UPDATE ticket_tiers SET sold_qty = MAX(0, sold_qty - 1) WHERE id = ?1`)
        .bind(row.tier_id)
        .run();
      released++;
    }
  }
  return released;
}

export interface PassCard {
  order_id: string;
  event_id: string;
  slug: string;
  event_title: string;
  city: string;
  venue: string;
  event_date: string;
  poster_url: string;
  tier_name: string;
  buyer_name: string;
  buyer_phone: string;
  amount: number;
  qr_token: string;
  checked_in: number;
  checked_in_at: string | null;
  created_at: string;
}

export async function getCustomerAuthByEmail(db: D1Database, email: string): Promise<CustomerAccount & { password_hash: string } | null> {
  return await db.prepare(`SELECT id, email, name, password_hash, created_at FROM customers WHERE email = ?1`)
    .bind(email.trim().toLowerCase()).first<CustomerAccount & { password_hash: string }>();
}

export async function getCustomerById(db: D1Database, id: string): Promise<CustomerAccount | null> {
  return await db.prepare(`SELECT id, email, name, created_at FROM customers WHERE id = ?1`)
    .bind(id).first<CustomerAccount>();
}

export async function createCustomerAccount(db: D1Database, input: { email: string; name: string; password_hash: string }): Promise<CustomerAccount> {
  const account: CustomerAccount = {
    id: generateId('cus'),
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    created_at: new Date().toISOString(),
  };
  await db.prepare(`INSERT INTO customers (id, email, name, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
    .bind(account.id, account.email, account.name, input.password_hash, account.created_at).run();
  return account;
}

export async function getCustomerPasses(db: D1Database, customerId: string): Promise<PassCard[]> {
  const { results } = await db.prepare(
    `SELECT o.id AS order_id, o.event_id, e.slug, e.title AS event_title,
      e.city, e.venue, e.event_date, e.poster_url, t.name AS tier_name,
      o.buyer_name, o.buyer_phone, o.amount, o.qr_token, o.checked_in,
      o.checked_in_at, o.created_at
     FROM orders o JOIN events e ON e.id = o.event_id JOIN ticket_tiers t ON t.id = o.tier_id
     WHERE o.customer_id = ?1 AND o.payment_status = 'PAID' AND o.qr_token IS NOT NULL
     ORDER BY o.created_at DESC`,
  ).bind(customerId).all<PassCard>();
  return results;
}

export async function getHostPasswordByEmail(db: D1Database, email: string): Promise<{ organizer: Organizer; password_hash: string } | null> {
  const row = await db.prepare(
    `SELECT o.id, o.name, o.email, o.phone, o.upi_id, o.created_at, h.password_hash
     FROM organizers o JOIN host_password_auth h ON h.organizer_id = o.id
     WHERE LOWER(o.email) = LOWER(?1)`,
  ).bind(email.trim()).first<Organizer & { password_hash: string }>();
  if (!row) return null;
  const { password_hash, ...organizer } = row;
  return { organizer, password_hash };
}

export async function createHostPasswordAccount(db: D1Database, input: { email: string; name: string; password_hash: string }): Promise<Organizer> {
  const normalized = input.email.trim().toLowerCase();
  const existing = await getOrganizerByEmail(db, normalized);
  if (existing) throw new Error('HOST_EMAIL_EXISTS');
  const organizer: Organizer = {
    id: generateId('org'), name: input.name.trim(), email: normalized,
    phone: '', upi_id: '', created_at: new Date().toISOString(),
  };
  await db.batch([
    db.prepare(`INSERT INTO organizers (id, name, email, phone, upi_id, created_at) VALUES (?1, ?2, ?3, '', '', ?4)`)
      .bind(organizer.id, organizer.name, organizer.email, organizer.created_at),
    db.prepare(`INSERT INTO host_password_auth (organizer_id, password_hash) VALUES (?1, ?2)`)
      .bind(organizer.id, input.password_hash),
  ]);
  return organizer;
}

export type ScanCheckInResult =
  | {
      valid: true;
      status: 'VALID';
      order_id: string;
      buyer_name: string;
      buyer_phone: string;
      tier_name: string;
      checked_in_at: string;
    }
  | {
      valid: false;
      status: 'ALREADY_SCANNED' | 'UNPAID' | 'WRONG_EVENT' | 'INVALID';
      message: string;
      buyer_name?: string;
      tier_name?: string;
      checked_in_at?: string;
    };

export async function atomicCheckIn(
  db: D1Database,
  signingSecret: string,
  eventId: string,
  rawToken: string,
): Promise<ScanCheckInResult> {
  const trimmed = rawToken.trim();
  const sigCheck = await verifyQrToken(signingSecret, trimmed, eventId);
  if (!sigCheck.valid) {
    if (sigCheck.reason === 'WRONG_EVENT') {
      return {
        valid: false,
        status: 'WRONG_EVENT',
        message: 'Ticket belongs to a different event!',
      };
    }
    return {
      valid: false,
      status: 'INVALID',
      message: 'Invalid or tampered QR pass.',
    };
  }

  const nowIso = new Date().toISOString();

  // Single atomic D1 statement for <200ms gate check-in
  const checked = await db
    .prepare(
      `UPDATE orders
       SET checked_in = 1, checked_in_at = ?1
       WHERE qr_token = ?2 AND event_id = ?3 AND payment_status = 'PAID' AND checked_in = 0
       RETURNING id, buyer_name, buyer_phone, checked_in_at,
         (SELECT name FROM ticket_tiers WHERE id = orders.tier_id) AS tier_name`,
    )
    .bind(nowIso, trimmed, eventId)
    .first<{
      id: string;
      buyer_name: string;
      buyer_phone: string;
      checked_in_at: string;
      tier_name: string;
    }>();

  if (checked) {
    return {
      valid: true,
      status: 'VALID',
      order_id: checked.id,
      buyer_name: checked.buyer_name,
      buyer_phone: checked.buyer_phone,
      tier_name: checked.tier_name || 'General',
      checked_in_at: checked.checked_in_at,
    };
  }

  const existing = await db
    .prepare(
      `SELECT o.event_id, o.payment_status, o.checked_in, o.checked_in_at, o.buyer_name, t.name AS tier_name
       FROM orders o
       JOIN ticket_tiers t ON t.id = o.tier_id
       WHERE o.qr_token = ?1`,
    )
    .bind(trimmed)
    .first<{
      event_id: string;
      payment_status: string;
      checked_in: number;
      checked_in_at: string | null;
      buyer_name: string;
      tier_name: string;
    }>();

  if (!existing) {
    return { valid: false, status: 'INVALID', message: 'Ticket not found in registry.' };
  }
  if (existing.event_id !== eventId) {
    return { valid: false, status: 'WRONG_EVENT', message: 'Ticket is for a different event.' };
  }
  if (existing.payment_status !== 'PAID') {
    return {
      valid: false,
      status: 'UNPAID',
      message: `Order is ${existing.payment_status}, not PAID.`,
      buyer_name: existing.buyer_name,
    };
  }
  if (existing.checked_in === 1) {
    return {
      valid: false,
      status: 'ALREADY_SCANNED',
      message: 'Already scanned at gate!',
      buyer_name: existing.buyer_name,
      tier_name: existing.tier_name,
      checked_in_at: existing.checked_in_at ?? undefined,
    };
  }
  return { valid: false, status: 'INVALID', message: 'Unable to validate pass.' };
}

export async function getOrganizerByEmail(db: D1Database, email: string): Promise<Organizer | null> {
  return await db
    .prepare(`SELECT * FROM organizers WHERE LOWER(email) = LOWER(?1)`)
    .bind(email.trim())
    .first<Organizer>();
}

export async function getOrganizerById(db: D1Database, id: string): Promise<Organizer | null> {
  return await db.prepare(`SELECT * FROM organizers WHERE id = ?1`).bind(id).first<Organizer>();
}

export async function upsertOrganizerByEmail(
  db: D1Database,
  email: string,
  name?: string,
): Promise<Organizer> {
  const normalized = email.trim().toLowerCase();
  const existing = await getOrganizerByEmail(db, normalized);
  if (existing) return existing;

  const id = generateId('org');
  const displayName = name?.trim() || normalized.split('@')[0].replace(/[._-]/g, ' ');
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO organizers (id, name, email, phone, upi_id, created_at)
       VALUES (?1, ?2, ?3, '', '', ?4)`,
    )
    .bind(id, displayName, normalized, createdAt)
    .run();

  return {
    id,
    name: displayName,
    email: normalized,
    phone: '',
    upi_id: '',
    created_at: createdAt,
  };
}

export async function getOrganizerDashboard(
  db: D1Database,
  organizerId: string,
): Promise<{
  totals: { total_events: number; total_sold: number; gross_revenue: number; total_checked_in: number };
  events: OrganizerEventStats[];
}> {
  const { results: events } = await db
    .prepare(
      `SELECT
        e.*,
        COALESCE((SELECT SUM(t.total_qty) FROM ticket_tiers t WHERE t.event_id = e.id), 0) AS total_capacity,
        COALESCE((SELECT COUNT(*) FROM orders o WHERE o.event_id = e.id AND o.payment_status = 'PAID'), 0) AS tickets_sold,
        COALESCE((SELECT SUM(o.amount) FROM orders o WHERE o.event_id = e.id AND o.payment_status = 'PAID'), 0) AS gross_revenue,
        COALESCE((SELECT COUNT(*) FROM orders o WHERE o.event_id = e.id AND o.payment_status = 'PAID' AND o.checked_in = 1), 0) AS checked_in_count,
        COALESCE((SELECT COUNT(*) FROM orders o WHERE o.event_id = e.id AND o.payment_status = 'PENDING'), 0) AS pending_orders
      FROM events e
      WHERE e.organizer_id = ?1
      ORDER BY e.created_at DESC`,
    )
    .bind(organizerId)
    .all<OrganizerEventStats>();

  const totals = events.reduce(
    (acc, ev) => {
      acc.total_events += 1;
      acc.total_sold += Number(ev.tickets_sold || 0);
      acc.gross_revenue += Number(ev.gross_revenue || 0);
      acc.total_checked_in += Number(ev.checked_in_count || 0);
      return acc;
    },
    { total_events: 0, total_sold: 0, gross_revenue: 0, total_checked_in: 0 },
  );

  return { totals, events };
}

export async function createEventWithTiers(
  db: D1Database,
  organizerId: string,
  input: {
    title: string;
    city: string;
    venue: string;
    event_date: string;
    poster_url: string;
    upi_id: string;
    organizer_name?: string;
    tiers: Array<{ name: string; price: number; total_qty: number }>;
  },
): Promise<{ event: EventRecord; tiers: TicketTier[] }> {
  const eventId = generateId('evt');
  const baseSlug = slugify(`${input.title}-${input.city}`);
  let slug = baseSlug;
  const slugConflict = await db
    .prepare(`SELECT id FROM events WHERE slug = ?1`)
    .bind(slug)
    .first<{ id: string }>();
  if (slugConflict) {
    slug = `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`;
  }

  const scannerPin = generatePin();
  const createdAt = new Date().toISOString();

  // Keep organizer UPI ID & name up-to-date
  await db
    .prepare(
      `UPDATE organizers
       SET upi_id = ?1,
           name = CASE WHEN ?2 != '' THEN ?2 ELSE name END
       WHERE id = ?3`,
    )
    .bind(input.upi_id.trim(), (input.organizer_name ?? '').trim(), organizerId)
    .run();

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO events (
          id, organizer_id, slug, title, city, venue, event_date, poster_url, status, scanner_pin, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'LIVE', ?9, ?10)`,
      )
      .bind(
        eventId,
        organizerId,
        slug,
        input.title.trim(),
        input.city.trim(),
        input.venue.trim(),
        input.event_date.trim(),
        input.poster_url.trim() || '/media/preset/default-night.svg',
        scannerPin,
        createdAt,
      ),
  ];

  const createdTiers: TicketTier[] = [];
  for (const t of input.tiers) {
    const tierId = generateId('tier');
    const tier: TicketTier = {
      id: tierId,
      event_id: eventId,
      name: t.name.trim(),
      price: Number(t.price),
      total_qty: Math.floor(Number(t.total_qty)),
      sold_qty: 0,
    };
    createdTiers.push(tier);
    statements.push(
      db
        .prepare(
          `INSERT INTO ticket_tiers (id, event_id, name, price, total_qty, sold_qty)
           VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        )
        .bind(tier.id, tier.event_id, tier.name, tier.price, tier.total_qty),
    );
  }

  await db.batch(statements);

  const event: EventRecord = {
    id: eventId,
    organizer_id: organizerId,
    slug,
    title: input.title.trim(),
    city: input.city.trim(),
    venue: input.venue.trim(),
    event_date: input.event_date.trim(),
    poster_url: input.poster_url.trim() || '/media/preset/default-night.svg',
    status: 'LIVE',
    scanner_pin: scannerPin,
    created_at: createdAt,
  };

  return { event, tiers: createdTiers };
}

export async function getEventAttendees(
  db: D1Database,
  eventId: string,
  organizerId: string,
  search?: string,
  status?: string,
): Promise<{ event: EventRecord; attendees: AttendeeRow[] } | null> {
  const event = await db
    .prepare(`SELECT * FROM events WHERE id = ?1 AND organizer_id = ?2`)
    .bind(eventId, organizerId)
    .first<EventRecord>();

  if (!event) return null;

  const clauses = [`o.event_id = ?1`];
  const params: unknown[] = [eventId];

  if (status && status !== 'ALL') {
    clauses.push(`o.payment_status = ?`);
    params.push(status);
  }

  if (search && search.trim()) {
    clauses.push(
      `(LOWER(o.buyer_name) LIKE LOWER(?) OR o.buyer_phone LIKE ? OR LOWER(o.id) LIKE LOWER(?) OR LOWER(COALESCE(o.utr_ref, '')) LIKE LOWER(?))`,
    );
    const p = `%${search.trim()}%`;
    params.push(p, p, p, p);
  }

  const { results } = await db
    .prepare(
      `SELECT
        o.id, o.buyer_name, o.buyer_phone, o.buyer_email,
        t.name AS tier_name, o.amount, o.payment_status, o.utr_ref,
        o.checked_in, o.checked_in_at, o.created_at
      FROM orders o
      JOIN ticket_tiers t ON t.id = o.tier_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY o.created_at DESC`,
    )
    .bind(...params)
    .all<AttendeeRow>();

  return { event, attendees: results };
}

export async function rotateEventScannerPin(
  db: D1Database,
  eventId: string,
  organizerId: string,
): Promise<string | null> {
  const newPin = generatePin();
  const updated = await db
    .prepare(
      `UPDATE events SET scanner_pin = ?1
       WHERE id = ?2 AND organizer_id = ?3
       RETURNING scanner_pin`,
    )
    .bind(newPin, eventId, organizerId)
    .first<{ scanner_pin: string }>();
  return updated?.scanner_pin ?? null;
}
