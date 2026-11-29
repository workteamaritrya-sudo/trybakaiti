import { PublicLayout } from './layout';
import type { EventDetail, EventSummary } from '../types';
import type { OrderDetailsView } from '../lib/db';
import { buildUpiLinks, formatInr } from '../lib/upi';
import type { CustomerAccount } from '../types';

function formatEventDate(isoOrLocal: string): string {
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function DiscoveryFeedPage(props: {
  events: EventSummary[];
  cities: string[];
  selectedCity: string;
  searchQuery: string;
  adminUrl: string;
  detectedCity?: string;
}) {
  return (
    <PublicLayout
      title="Zero Fee Event Tickets Across India | TryBakaiti"
      description="Discover concerts, comedy, workshops, nightlife and things to do across India. Book directly with zero booking or convenience fees."
      canonicalPath="/"
      activeNav="discover"
      adminUrl={props.adminUrl}
      detectedCity={props.detectedCity}
      script="/assets/public.js"
    >
      <section class="container" style="padding-top:32px;">
        <div class="market-hero">
          <div style="max-width:650px;">
            <span class="pill pill-accent" style="margin-bottom:14px;">YOUR CITY. YOUR KIND OF FUN.</span>
            <h1 style="font-size:clamp(2.2rem, 6vw, 4.5rem);line-height:0.98;font-weight:950;letter-spacing:-0.055em;margin:4px 0 14px;">
              Make plans.<br /><span style="color:var(--accent);">Skip the fees.</span>
            </h1>
            <p style="color:var(--muted);margin:0;max-width:520px;font-size:1.05rem;">
              Find concerts, comedy, workshops and nights worth going out for. The ticket price is the price. Always zero booking fees.
            </p>
          </div>
          <div class="hero-stamp" aria-hidden="true"><span>₹0</span><small>booking<br />fee</small></div>
        </div>

        <div class="discovery-tools">
          <input
            id="tb-search-input"
            type="search"
            class="input"
            value={props.searchQuery}
            placeholder="What are you in the mood for?"
            aria-label="Search events, venues, or artists"
          />
          <div class="chips" id="tb-city-chips" role="tablist" aria-label="Filter by city">
            <button
              type="button"
              class={`chip ${props.selectedCity === 'all' ? 'active' : ''}`}
              data-city="all"
            >
              All India
            </button>
            {props.cities.map((city) => (
              <button
                type="button"
                class={`chip ${props.selectedCity.toLowerCase() === city.toLowerCase() ? 'active' : ''}`}
                data-city={city}
              >
                {city}
              </button>
            ))}
          </div>
        </div>

        <div id="tb-events-grid" class="grid-events">
          {props.events.length === 0 ? (
            <div class="empty-discovery" style="grid-column:1/-1;">
              <div class="empty-icon" aria-hidden="true">✳</div>
              <p class="eyebrow">THE CALENDAR IS CLEAR</p>
              <h2>No events just yet.</h2>
              <p>We’re getting the good stuff ready. Check back soon for plans worth leaving home for.</p>
            </div>
          ) : (
            props.events.map((ev) => (
              <a href={`/e/${ev.slug}`} class="card event-card">
                <div class="poster-wrap">
                  <img src={ev.poster_url || '/media/preset/default-night.svg'} alt={ev.title} loading="lazy" />
                  <span class="poster-badge">{ev.city}</span>
                  <span class="poster-seats tabular">
                    {ev.seats_left > 0 ? `${ev.seats_left} left` : 'SOLD OUT'}
                  </span>
                </div>
                <div class="card-pad" style="display:flex;flex-direction:column;gap:6px;flex:1;">
                  <div style="font-size:0.78rem;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:0.04em;">
                    {formatEventDate(ev.event_date)}
                  </div>
                  <h2 style="font-size:1.05rem;font-weight:800;margin:0;letter-spacing:-0.01em;">
                    {ev.title}
                  </h2>
                  <p style="font-size:0.84rem;color:var(--muted);margin:0;">{ev.venue}</p>
                  <div style="margin-top:auto;padding-top:10px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--border);">
                    <span class="tabular" style="font-weight:800;font-size:1rem;">
                      {ev.min_price > 0 ? `From ${formatInr(ev.min_price)}` : 'Free Entry'}
                    </span>
                    <span style="font-size:0.8125rem;font-weight:700;color:var(--accent);">Book →</span>
                  </div>
                </div>
              </a>
            ))
          )}
        </div>
      </section>
    </PublicLayout>
  );
}

export function CustomerAuthPage(props: { nextUrl: string; mode?: string }) {
  return (
    <PublicLayout title="Sign in or create an account | TryBakaiti" description="Sign in to TryBakaiti to keep your event tickets together." canonicalPath="/login" noIndex script="/assets/customer-auth.js">
      <section class="container-narrow auth-shell">
        <div class="auth-kicker">YOUR PLANS, IN ONE PLACE</div>
        <h1>Welcome to the fun side.</h1>
        <p>Sign in or create a free account to keep your TryBakaiti tickets together.</p>
        <div id="tb-customer-auth-message" class="alert" style="display:none;" />
        <form id="tb-customer-login-form" data-next={props.nextUrl}>
          <div class="field"><label class="label" for="customer-login-email">Email</label><input id="customer-login-email" name="email" class="input" type="email" autocomplete="email" required /></div>
          <div class="field"><label class="label" for="customer-login-password">Password</label><input id="customer-login-password" name="password" class="input" type="password" autocomplete="current-password" minlength={10} required /></div>
          <button class="btn btn-primary btn-block" type="submit">Sign in</button>
        </form>
        <div class="auth-divider">NEW TO TRYBAKAITI?</div>
        <form id="tb-customer-register-form">
          <div class="field"><label class="label" for="customer-register-name">Your name</label><input id="customer-register-name" name="name" class="input" autocomplete="name" minlength={2} maxlength={80} required /></div>
          <div class="field"><label class="label" for="customer-register-email">Email</label><input id="customer-register-email" name="email" class="input" type="email" autocomplete="email" required /></div>
          <div class="field"><label class="label" for="customer-register-password">Create a password</label><input id="customer-register-password" name="password" class="input" type="password" autocomplete="new-password" minlength={10} maxlength={128} required /><small style="color:var(--muted);">Use at least 10 characters.</small></div>
          <button class="btn btn-secondary btn-block" type="submit">Create customer account</button>
        </form>
        <p class="auth-role-note">Customer accounts are separate from host accounts. Hosts can use the admin portal with the same email and a different password.</p>
      </section>
    </PublicLayout>
  );
}

export function EventDetailPage(props: { event: EventDetail; adminUrl: string; customerSignedIn: boolean }) {
  const { event } = props;
  const firstAvailableTier = event.tiers.find((t) => t.sold_qty < t.total_qty) || event.tiers[0];

  return (
    <PublicLayout
      title={`${event.title} Tickets in ${event.city} | TryBakaiti`}
      description={`Book ${event.title} at ${event.venue}, ${event.city}. See dates and ticket options with zero booking fees on TryBakaiti.`}
      canonicalPath={`/e/${event.slug}`}
      imageUrl={event.poster_url.startsWith('http') ? event.poster_url : `https://trybakaiti.in${event.poster_url}`}
      activeNav="discover"
      adminUrl={props.adminUrl}
      script="/assets/public.js"
    >
      <section class="container" style="padding-top:24px;" id="tb-event-page" data-slug={event.slug} data-event-id={event.id}>
        <a href="/" style="display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:0.875rem;font-weight:600;margin-bottom:14px;">
          ← All events
        </a>

        <div class="split-detail">
          <div class="card" style="overflow:hidden;">
            <div class="poster-wrap">
              <img src={event.poster_url || '/media/preset/default-night.svg'} alt={event.title} />
              <span class="poster-badge">{event.city}</span>
            </div>
            <div class="card-pad" style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:0.75rem;color:var(--muted);">Presented by</div>
                <div style="font-weight:700;">{event.organizer_name}</div>
              </div>
              <span class={`pill tabular ${event.seats_left <= 10 ? 'pill-warn' : 'pill-accent'}`} id="tb-live-seat-counter">
                {event.seats_left > 0 ? `${event.seats_left} seats live` : 'SOLD OUT'}
              </span>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:18px;">
            <div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <span class="pill pill-accent">{formatEventDate(event.event_date)}</span>
                <span class="pill">{event.city}</span>
              </div>
              <h1 style="font-size:clamp(1.6rem, 3.5vw, 2.25rem);font-weight:900;letter-spacing:-0.03em;margin:0 0 8px;">
                {event.title}
              </h1>
              <p style="margin:0;color:var(--muted);font-size:0.95rem;">Venue: {event.venue}</p>
            </div>

            <div class="card card-pad">
              <h2 style="font-size:1rem;font-weight:800;margin:0 0 12px;">1. Select Ticket Tier</h2>
              <div style="display:flex;flex-direction:column;gap:10px;" id="tb-tier-list">
                {event.tiers.map((tier) => {
                  const left = Math.max(0, tier.total_qty - tier.sold_qty);
                  const isSoldOut = left <= 0;
                  const isSelected = firstAvailableTier?.id === tier.id && !isSoldOut;
                  return (
                    <label
                      class={`tier-option ${isSelected ? 'selected' : ''} ${isSoldOut ? 'soldout' : ''}`}
                      data-tier-id={tier.id}
                      data-price={tier.price}
                      data-left={left}
                    >
                      <div style="display:flex;align-items:center;gap:12px;">
                        <input
                          type="radio"
                          name="tierId"
                          value={tier.id}
                          checked={isSelected}
                          disabled={isSoldOut}
                          style="accent-color:var(--accent);width:18px;height:18px;"
                        />
                        <div>
                          <div style="font-weight:700;">{tier.name}</div>
                          <div class="tabular" style="font-size:0.78rem;color:var(--muted);">
                            {isSoldOut ? 'Sold out' : `${left} of ${tier.total_qty} remaining`}
                          </div>
                        </div>
                      </div>
                      <div class="tabular" style="font-weight:800;font-size:1.0625rem;">
                        {formatInr(tier.price)}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {props.customerSignedIn ? <form id="tb-booking-form" class="card card-pad">
              <h2 style="font-size:1rem;font-weight:800;margin:0 0 12px;">2. Attendee Details</h2>
              <div id="tb-booking-error" class="alert alert-err" style="display:none;" />

              <div class="field">
                <label class="label" for="buyerName">Full Name</label>
                <input id="buyerName" name="buyerName" type="text" class="input" required placeholder="e.g. Aarav Sharma" />
              </div>

              <div class="field">
                <label class="label" for="buyerPhone">WhatsApp / Mobile Number (10 digits)</label>
                <input
                  id="buyerPhone"
                  name="buyerPhone"
                  type="tel"
                  inputmode="numeric"
                  class="input"
                  required
                  placeholder="9876543210"
                />
              </div>

              <div class="field">
                <label class="label" for="buyerEmail">Email for Pass Backup</label>
                <input id="buyerEmail" name="buyerEmail" type="email" class="input" required placeholder="aarav@example.com" />
              </div>

              <button
                type="submit"
                id="tb-reserve-btn"
                class="btn btn-primary btn-block"
                disabled={event.seats_left <= 0}
              >
                {event.seats_left > 0
                  ? `Lock Seat & Pay ${formatInr(firstAvailableTier?.price ?? 0)}`
                  : 'Sold Out'}
              </button>
              <p style="font-size:0.75rem;color:var(--muted);text-align:center;margin:10px 0 0;">
                Atomic seat lock holds your ticket for 15 minutes during UPI payment.
              </p>
            </form> : <div class="card card-pad">
              <h2 style="font-size:1.05rem;font-weight:850;margin:0 0 6px;">Ready to make it a plan?</h2>
              <p style="color:var(--muted);margin:0 0 14px;font-size:.88rem;">Sign in to book securely and keep your tickets together in your account.</p>
              <a href={`/login?next=${encodeURIComponent(`/e/${event.slug}`)}`} class="btn btn-primary btn-block">Sign in or create an account</a>
              <p style="color:var(--muted);font-size:.74rem;text-align:center;margin:10px 0 0;">The same email can also have a separate host account.</p>
            </div>}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function CheckoutPage(props: {
  details: OrderDetailsView;
  allowDemoVerify: boolean;
  adminUrl: string;
}) {
  const { order, event, tier, organizer_name, organizer_upi_id } = props.details;
  const upiLinks = buildUpiLinks({
    upiId: organizer_upi_id || 'trybakaiti@okicici',
    payeeName: organizer_name,
    orderId: order.id,
    eventTitle: event.title,
    amount: order.amount,
  });

  return (
    <PublicLayout
      title={`Checkout ${order.id} — TryBakaiti`}
      description="Complete your ticket payment securely on TryBakaiti."
      noIndex
      activeNav="discover"
      adminUrl={props.adminUrl}
      script="/assets/checkout.js"
    >
      <section
        class="container-narrow"
        style="padding-top:24px;"
        id="tb-checkout-root"
        data-order-id={order.id}
        data-status={order.payment_status}
        data-upi-uri={upiLinks.upiUri}
        data-qr-token={order.qr_token ?? ''}
        data-event-title={event.title}
        data-event-date={formatEventDate(event.event_date)}
        data-venue={`${event.venue}, ${event.city}`}
        data-tier-name={tier.name}
        data-buyer-name={order.buyer_name}
        data-buyer-phone={order.buyer_phone}
        data-amount={String(order.amount)}
        data-allow-demo={props.allowDemoVerify ? 'true' : 'false'}
      >
        <div class="card card-pad" style="margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:14px;">
            <div>
              <div class="mono" style="font-size:0.75rem;color:var(--muted);">ORDER {order.id}</div>
              <h1 style="font-size:1.25rem;font-weight:900;margin:2px 0 4px;">{event.title}</h1>
              <div style="font-size:0.84rem;color:var(--muted);">
                {tier.name} • {formatEventDate(event.event_date)}
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.72rem;color:var(--muted);text-transform:uppercase;">Locked Amount</div>
              <div class="tabular" style="font-size:1.5rem;font-weight:900;color:var(--accent);">
                {formatInr(order.amount)}
              </div>
            </div>
          </div>

          <div
            id="tb-payment-pending-box"
            style={order.payment_status === 'PAID' ? 'display:none;' : 'display:block;'}
          >
            {order.payment_status === 'EXPIRED' ? (
              <div class="alert alert-err">
                This seat reservation expired after 15 minutes.{' '}
                <a href={`/e/${event.slug}`} style="text-decoration:underline;">Book again →</a>
              </div>
            ) : (
              <>
                <div id="tb-checkout-status" class="alert" style="margin-bottom:14px;">
                  Tap any UPI app below to pay <strong>{formatInr(order.amount)}</strong> to{' '}
                  <span class="mono">{organizer_upi_id || 'trybakaiti@okicici'}</span>. Returning to this tab auto-checks your payment!
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
                  <a href={upiLinks.gpayUri} class="btn btn-secondary tb-upi-launch" data-app="gpay">
                    GPay
                  </a>
                  <a href={upiLinks.phonepeUri} class="btn btn-secondary tb-upi-launch" data-app="phonepe">
                    PhonePe
                  </a>
                  <a href={upiLinks.paytmUri} class="btn btn-secondary tb-upi-launch" data-app="paytm">
                    Paytm
                  </a>
                  <button type="button" id="tb-open-qr-modal" class="btn btn-primary">
                    Show UPI QR
                  </button>
                </div>

                <div style="border-top:1px solid var(--border);padding-top:14px;margin-top:14px;">
                  <form id="tb-utr-form">
                    <label class="label" for="utrRef">Paid via UPI? Enter 12-digit UTR / Ref ID</label>
                    <div style="display:flex;gap:8px;">
                      <input
                        id="utrRef"
                        name="utrRef"
                        type="text"
                        class="input mono"
                        placeholder="e.g. 432198765432"
                        value={order.utr_ref ?? ''}
                      />
                      <button type="submit" class="btn btn-primary" style="white-space:nowrap;">
                        Verify UTR
                      </button>
                    </div>
                  </form>
                  {props.allowDemoVerify ? (
                    <button
                      type="button"
                      id="tb-demo-verify-btn"
                      class="btn btn-secondary btn-block btn-sm"
                      style="margin-top:10px;"
                    >
                      Simulate Instant UPI Confirmation (Sandbox)
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <div
            id="tb-ticket-verified-box"
            style={order.payment_status === 'PAID' ? 'display:block;' : 'display:none;'}
          >
            <div class="alert alert-ok" style="text-align:center;">
              PAYMENT VERIFIED • CRYPTOGRAPHIC ENTRY PASS READY
            </div>
            <div
              style="background:#fff;border-radius:16px;padding:18px;max-width:260px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;"
              id="tb-pass-qr-container"
            />
            <div style="text-align:center;margin-bottom:16px;">
              <div style="font-weight:800;font-size:1.1rem;">{order.buyer_name}</div>
              <div class="mono" style="font-size:0.8rem;color:var(--muted);">
                {tier.name} • {order.id}
              </div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" id="tb-download-pass-btn" class="btn btn-primary" style="flex:1;">
                Download Pass PNG
              </button>
                <a href="/account" class="btn btn-secondary" style="flex:1;">
                My tickets
              </a>
            </div>
          </div>
        </div>

        <div id="tb-qr-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="UPI QR Code">
          <div class="modal-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <strong style="font-size:1rem;">Scan with any UPI App</strong>
              <button type="button" id="tb-close-qr-modal" class="btn btn-secondary btn-sm">Close</button>
            </div>
            <div
              id="tb-upi-qr-canvas"
              style="background:#fff;border-radius:14px;padding:16px;display:flex;justify-content:center;margin-bottom:12px;"
            />
            <div class="tabular" style="font-weight:800;font-size:1.2rem;color:var(--accent);">
              {formatInr(order.amount)}
            </div>
            <div class="mono" style="font-size:0.78rem;color:var(--muted);margin-top:4px;">
              {organizer_upi_id || 'trybakaiti@okicici'} • Ref: {order.id}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function MyPassesPage(props: { customer: CustomerAccount; adminUrl: string }) {
  return (
    <PublicLayout
      title="My tickets — TryBakaiti"
      description="Your TryBakaiti bookings and event entry tickets."
      canonicalPath="/account"
      noIndex
      activeNav="passes"
      adminUrl={props.adminUrl}
      script="/assets/passes.js"
    >
      <section class="container-narrow" style="padding-top:24px;">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:12px;">
          <div><h1 style="font-size:1.75rem;font-weight:900;letter-spacing:-0.03em;margin:0 0 6px;">My tickets</h1><p style="color:var(--muted);margin:0 0 18px;font-size:0.92rem;">Signed in as {props.customer.name} · {props.customer.email}</p></div>
          <button class="btn btn-secondary btn-sm" id="tb-customer-logout">Sign out</button>
        </div>
        <div id="tb-passes-error" class="alert alert-err" style="display:none;" />
        <div id="tb-passes-list" style="display:flex;flex-direction:column;gap:14px;" />
      </section>
    </PublicLayout>
  );
}
