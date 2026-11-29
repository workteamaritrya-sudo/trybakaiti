export interface Env {
  DB: D1Database;
  BUCKET?: R2Bucket;
  ASSETS?: Fetcher;
  PUBLIC_HOST: string;
  ADMIN_HOST: string;
  SIGNING_SECRET: string;
  WEBHOOK_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  DEV_SHOW_OTP?: string;
  ALLOW_DEMO_UPI_VERIFY?: string;
}

export interface Organizer {
  id: string;
  name: string;
  email: string;
  phone: string;
  upi_id: string;
  created_at: string;
}

export interface CustomerAccount {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface HostPasswordAccount extends Organizer {
  password_hash: string;
}

export type EventStatus = 'DRAFT' | 'LIVE' | 'ENDED' | 'CANCELLED';

export interface EventRecord {
  id: string;
  organizer_id: string;
  slug: string;
  title: string;
  city: string;
  venue: string;
  event_date: string;
  poster_url: string;
  status: EventStatus;
  scanner_pin: string;
  created_at: string;
}

export interface TicketTier {
  id: string;
  event_id: string;
  name: string;
  price: number;
  total_qty: number;
  sold_qty: number;
}

export type PaymentStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED';

export interface OrderRecord {
  id: string;
  event_id: string;
  tier_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string;
  amount: number;
  payment_status: PaymentStatus;
  utr_ref: string | null;
  qr_token: string | null;
  checked_in: number;
  checked_in_at: string | null;
  created_at: string;
}

export interface EventSummary extends EventRecord {
  min_price: number;
  total_capacity: number;
  total_sold: number;
  seats_left: number;
}

export interface EventDetail extends EventRecord {
  organizer_name: string;
  organizer_upi_id: string;
  tiers: TicketTier[];
  total_capacity: number;
  total_sold: number;
  seats_left: number;
}

export interface AttendeeRow {
  id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string;
  tier_name: string;
  amount: number;
  payment_status: PaymentStatus;
  utr_ref: string | null;
  checked_in: number;
  checked_in_at: string | null;
  created_at: string;
}

export interface OrganizerEventStats extends EventRecord {
  tickets_sold: number;
  total_capacity: number;
  gross_revenue: number;
  checked_in_count: number;
  pending_orders: number;
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  exp: number;
}

export interface CrewSessionPayload {
  eventId: string;
  exp: number;
}
