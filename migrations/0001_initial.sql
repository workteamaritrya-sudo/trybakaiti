-- TryBakaiti Cloudflare D1 Schema
-- Atomic inventory & sub-200ms gate check-in optimized

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS organizers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  upi_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  city TEXT NOT NULL,
  venue TEXT NOT NULL,
  event_date TEXT NOT NULL,
  poster_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'LIVE' CHECK (status IN ('DRAFT', 'LIVE', 'ENDED', 'CANCELLED')),
  scanner_pin TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (organizer_id) REFERENCES organizers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ticket_tiers (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL CHECK (price >= 0),
  total_qty INTEGER NOT NULL CHECK (total_qty > 0),
  sold_qty INTEGER NOT NULL DEFAULT 0 CHECK (sold_qty >= 0 AND sold_qty <= total_qty),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'EXPIRED', 'FAILED')),
  utr_ref TEXT,
  qr_token TEXT UNIQUE,
  checked_in INTEGER NOT NULL DEFAULT 0 CHECK (checked_in IN (0, 1)),
  checked_in_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS otp_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Performance indexes for edge queries
CREATE INDEX IF NOT EXISTS idx_events_status_city_date ON events(status, city, event_date);
CREATE INDEX IF NOT EXISTS idx_events_organizer ON events(organizer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tiers_event ON ticket_tiers(event_id, price ASC);
CREATE INDEX IF NOT EXISTS idx_orders_event_status ON orders(event_id, payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone_status ON orders(buyer_phone, payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_pending_expiry ON orders(payment_status, created_at);
