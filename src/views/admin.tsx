import { AdminLayout } from './layout';
import type { AttendeeRow, EventRecord, Organizer, OrganizerEventStats } from '../types';
import { formatInr } from '../lib/upi';

export function AdminLoginPage() {
  return (
    <AdminLayout title="Host sign in | TryBakaiti" hideNav script="/assets/admin.js">
      <section class="container-narrow auth-shell">
        <div class="auth-kicker">TRYBAKAITI FOR HOSTS</div>
        <h1>Bring your event to more people.</h1>
        <p>Manage listings, ticket sales and entry from your host account.</p>
        <div id="tb-host-auth-message" class="alert" style="display:none;" />
        <form id="tb-host-login-form">
          <div class="field"><label class="label" for="host-login-email">Host email</label><input id="host-login-email" class="input" type="email" autocomplete="username" required /></div>
          <div class="field"><label class="label" for="host-login-password">Password</label><input id="host-login-password" class="input" type="password" autocomplete="current-password" minlength={10} required /></div>
          <button class="btn btn-primary btn-block" type="submit">Sign in to host dashboard</button>
        </form>
        <div class="auth-divider">NEW HOST?</div>
        <form id="tb-host-register-form">
          <div class="field"><label class="label" for="host-register-name">Host or collective name</label><input id="host-register-name" class="input" autocomplete="organization" minlength={2} maxlength={80} required /></div>
          <div class="field"><label class="label" for="host-register-email">Host email</label><input id="host-register-email" class="input" type="email" autocomplete="email" required /></div>
          <div class="field"><label class="label" for="host-register-password">Create a password</label><input id="host-register-password" class="input" type="password" autocomplete="new-password" minlength={10} maxlength={128} required /><small style="color:var(--muted);">Use at least 10 characters.</small></div>
          <button class="btn btn-secondary btn-block" type="submit">Create host account</button>
        </form>
        <p class="auth-role-note">Host accounts are separate from customer accounts. The same email can have one account in each portal.</p>
        <details class="auth-legacy">
          <summary>Already use an email sign-in code?</summary>
          <form id="tb-otp-request-form" style="margin-top:14px;">
            <div class="field"><label class="label" for="loginEmail">Host email</label><input id="loginEmail" type="email" class="input" required /></div>
            <button type="submit" class="btn btn-secondary btn-block" id="tb-send-otp-btn">Send 6-digit code</button>
          </form>
          <form id="tb-otp-verify-form" style="display:none;margin-top:14px;">
            <div class="field"><label class="label" for="loginName">Host or collective name</label><input id="loginName" type="text" class="input" /></div>
            <div class="field"><label class="label" for="loginOtp">6-digit code</label><input id="loginOtp" type="text" inputmode="numeric" maxlength={6} class="input mono" required /></div>
            <button type="submit" class="btn btn-primary btn-block" id="tb-verify-otp-btn">Verify and continue</button>
          </form>
          <div id="tb-login-msg" class="alert" style="display:none;margin-top:12px;" />
        </details>
        <p class="auth-role-note"><a href="https://trybakaiti.in/login" style="color:var(--accent);">Looking for your customer account? Sign in here →</a></p>
      </section>
    </AdminLayout>
  );
}

export function AdminDashboardPage(props: {
  organizer: Organizer;
  totals: { total_events: number; total_sold: number; gross_revenue: number; total_checked_in: number };
  events: OrganizerEventStats[];
  publicOrigin: string;
}) {
  return (
    <AdminLayout
      title="Organizer Dashboard — TryBakaiti Admin"
      organizerEmail={props.organizer.email}
      script="/assets/admin.js"
    >
      <section class="container" style="padding-top:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
          <div>
            <div style="font-size:0.8rem;color:var(--muted);">Welcome back, {props.organizer.name}</div>
            <h1 style="font-size:1.75rem;font-weight:900;letter-spacing:-0.03em;margin:2px 0 0;">
              Organizer Overview
            </h1>
          </div>
          <a href="/create" class="btn btn-primary">
            + Launch Event in 60s
          </a>
        </div>

        <div class="stats-grid" style="margin-bottom:24px;">
          <div class="card card-pad">
            <div style="font-size:0.78rem;color:var(--muted);font-weight:600;">CREATED EVENTS</div>
            <div class="stat-val tabular">{props.totals.total_events}</div>
          </div>
          <div class="card card-pad">
            <div style="font-size:0.78rem;color:var(--muted);font-weight:600;">TICKETS SOLD</div>
            <div class="stat-val tabular" style="color:var(--accent);">{props.totals.total_sold}</div>
          </div>
          <div class="card card-pad">
            <div style="font-size:0.78rem;color:var(--muted);font-weight:600;">GROSS REVENUE</div>
            <div class="stat-val tabular">{formatInr(props.totals.gross_revenue)}</div>
          </div>
          <div class="card card-pad">
            <div style="font-size:0.78rem;color:var(--muted);font-weight:600;">LIVE CHECK-INS</div>
            <div class="stat-val tabular" style="color:#86efac;">{props.totals.total_checked_in}</div>
          </div>
        </div>

        <h2 style="font-size:1.1rem;font-weight:800;margin:0 0 12px;">Your Events</h2>

        {props.events.length === 0 ? (
          <div class="card card-pad" style="text-align:center;padding:42px 20px;">
            <h3 style="margin:0 0 6px;">No events created yet</h3>
            <p style="color:var(--muted);margin:0 0 16px;">Publish your first event page with instant UPI checkout in under 60 seconds.</p>
            <a href="/create" class="btn btn-primary">Create Your First Event</a>
          </div>
        ) : (
          <div style="display:flex;flex-direction:column;gap:12px;">
            {props.events.map((ev) => {
              const publicLink = `${props.publicOrigin}/e/${ev.slug}`;
              return (
                <div class="card card-pad" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
                  <div style="display:flex;align-items:center;gap:14px;min-width:240px;flex:1;">
                    <img
                      src={ev.poster_url || '/media/preset/default-night.svg'}
                      alt={ev.title}
                      style="width:64px;height:80px;object-fit:cover;border-radius:10px;border:1px solid var(--border);"
                    />
                    <div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="pill pill-accent">{ev.status}</span>
                        <span style="font-size:0.78rem;color:var(--muted);">{ev.city} • {ev.venue}</span>
                      </div>
                      <div style="font-size:1.05rem;font-weight:800;margin:4px 0;">{ev.title}</div>
                      <a href={publicLink} target="_blank" rel="noopener" class="mono" style="font-size:0.78rem;color:var(--accent);">
                        /e/{ev.slug} ↗
                      </a>
                    </div>
                  </div>

                  <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;">
                    <div class="tabular">
                      <div style="font-size:0.72rem;color:var(--muted);">SOLD</div>
                      <div style="font-weight:800;">{ev.tickets_sold} / {ev.total_capacity}</div>
                    </div>
                    <div class="tabular">
                      <div style="font-size:0.72rem;color:var(--muted);">REVENUE</div>
                      <div style="font-weight:800;">{formatInr(ev.gross_revenue)}</div>
                    </div>
                    <div class="tabular">
                      <div style="font-size:0.72rem;color:var(--muted);">CHECKED IN</div>
                      <div style="font-weight:800;color:#86efac;">{ev.checked_in_count}</div>
                    </div>
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <a href={`/event/${ev.id}/attendees`} class="btn btn-secondary btn-sm">
                      Attendees &amp; CSV
                    </a>
                    <a href={`/scan/${ev.id}`} class="btn btn-primary btn-sm">
                      Open Gate Scanner
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AdminLayout>
  );
}

export function AdminCreateEventPage(props: { organizer: Organizer }) {
  return (
    <AdminLayout
      title="Create Event in 60s — TryBakaiti Admin"
      organizerEmail={props.organizer.email}
      script="/assets/admin.js"
    >
      <section class="container-narrow" style="padding-top:24px;padding-bottom:48px;">
        <a href="/dashboard" style="display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:0.875rem;font-weight:600;margin-bottom:12px;">
          ← Back to dashboard
        </a>
        <h1 style="font-size:1.65rem;font-weight:900;letter-spacing:-0.03em;margin:0 0 6px;">
          60-Second Event Setup
        </h1>
        <p style="color:var(--muted);margin:0 0 18px;font-size:0.9rem;">
          Publish instantly to get a live booking link, UPI checkout, and gate scanner PIN.
        </p>

        <div id="tb-create-error" class="alert alert-err" style="display:none;" />
        <div id="tb-create-success" class="alert alert-ok" style="display:none;" />

        <form id="tb-create-event-form" class="card card-pad">
          <div class="field">
            <label class="label" for="evtTitle">Event Title</label>
            <input id="evtTitle" name="title" type="text" class="input" required placeholder="e.g. Midnight Baithak Live" />
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="field">
              <label class="label" for="evtCity">City</label>
              <input id="evtCity" name="city" type="text" class="input" required placeholder="Mumbai" />
            </div>
            <div class="field">
              <label class="label" for="evtDate">Date &amp; Time</label>
              <input id="evtDate" name="event_date" type="datetime-local" class="input" required />
            </div>
          </div>

          <div class="field">
            <label class="label" for="evtVenue">Venue Address</label>
            <input id="evtVenue" name="venue" type="text" class="input" required placeholder="antiSOCIAL, Lower Parel" />
          </div>

          <div class="field">
            <label class="label" for="evtUpi">Organizer UPI ID (payouts go straight here)</label>
            <input
              id="evtUpi"
              name="upi_id"
              type="text"
              class="input mono"
              required
              value={props.organizer.upi_id}
              placeholder="collective@okicici"
            />
          </div>

          <div class="field">
            <label class="label" for="evtPosterUrl">Event poster image URL (optional)</label>
            <div style="display:flex;gap:10px;align-items:center;">
              <input
                id="evtPosterUrl"
                name="poster_url"
                type="url"
                class="input"
                placeholder="https://example.com/poster.jpg"
                value="/media/preset/default-night.svg"
                style="padding:9px;"
              />
            </div>
            <small class="muted">Use a public HTTPS image link. Leave blank to use the TryBakaiti default poster.</small>
            <img
              id="tb-poster-preview"
              src="/media/preset/default-night.svg"
              alt="Poster preview"
              style="margin-top:10px;width:120px;height:150px;object-fit:cover;border-radius:10px;border:1px solid var(--border);"
            />
          </div>

          <div style="border-top:1px solid var(--border);padding-top:14px;margin-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong style="font-size:0.95rem;">Ticket Tiers</strong>
              <button type="button" id="tb-add-tier-btn" class="btn btn-secondary btn-sm">
                + Add Tier
              </button>
            </div>
            <div id="tb-tiers-container" style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
              <div class="tb-tier-row" style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:center;">
                <input type="text" class="input tier-name" placeholder="Tier Name (e.g. Early Bird)" value="Early Bird" required />
                <input type="number" class="input tier-price tabular" placeholder="₹ Price" value="499" min="0" required />
                <input type="number" class="input tier-qty tabular" placeholder="Qty" value="100" min="1" required />
                <button type="button" class="btn btn-danger btn-sm tb-remove-tier" title="Remove">×</button>
              </div>
            </div>
          </div>

          <button type="submit" id="tb-publish-btn" class="btn btn-primary btn-block">
            Publish Event &amp; Generate Link
          </button>
        </form>
      </section>
    </AdminLayout>
  );
}

export function AdminAttendeesPage(props: {
  organizer: Organizer;
  event: EventRecord;
  attendees: AttendeeRow[];
  publicOrigin: string;
}) {
  return (
    <AdminLayout
      title={`Attendees: ${props.event.title} — TryBakaiti Admin`}
      organizerEmail={props.organizer.email}
      script="/assets/admin.js"
    >
      <section
        class="container"
        style="padding-top:24px;padding-bottom:48px;"
        id="tb-attendees-root"
        data-event-id={props.event.id}
      >
        <a href="/dashboard" style="display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:0.875rem;font-weight:600;margin-bottom:12px;">
          ← Back to dashboard
        </a>

        <div style="display:flex;justify-content:space-between;align-items:start;flex-wrap:wrap;gap:16px;margin-bottom:18px;">
          <div>
            <h1 style="font-size:1.6rem;font-weight:900;margin:0 0 4px;">{props.event.title}</h1>
            <div style="color:var(--muted);font-size:0.875rem;">
              {props.event.city} • {props.event.venue} •{' '}
              <a href={`${props.publicOrigin}/e/${props.event.slug}`} target="_blank" rel="noopener" style="color:var(--accent);">
                Public Page ↗
              </a>
            </div>
          </div>

          <div class="card card-pad" style="display:flex;align-items:center;gap:14px;">
            <div>
              <div style="font-size:0.72rem;color:var(--muted);font-weight:700;">GATE CREW PIN</div>
              <div id="tb-crew-pin" class="mono" style="font-size:1.35rem;font-weight:900;color:var(--accent);letter-spacing:0.15em;">
                {props.event.scanner_pin}
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" id="tb-rotate-pin-btn" class="btn btn-secondary btn-sm">
                Rotate PIN
              </button>
              <a href={`/scan/${props.event.id}`} class="btn btn-primary btn-sm">
                Open Scanner
              </a>
            </div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div style="display:flex;gap:8px;flex:1;min-width:260px;">
            <input
              id="tb-attendee-search"
              type="search"
              class="input"
              placeholder="Search buyer name, phone, Order ID, or UTR..."
              style="max-width:360px;"
            />
            <select id="tb-attendee-status" class="input" style="max-width:160px;">
              <option value="ALL">All Statuses</option>
              <option value="PAID">Paid Only</option>
              <option value="PENDING">Pending</option>
              <option value="EXPIRED">Expired</option>
            </select>
          </div>
          <a
            href={`/api/admin/events/${props.event.id}/attendees?format=csv`}
            class="btn btn-secondary"
            download
          >
            Export CSV ↓
          </a>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Buyer</th>
                <th>Phone</th>
                <th>Tier</th>
                <th>Order ID</th>
                <th>Status / UTR</th>
                <th>Check-In</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="tb-attendees-tbody">
              {props.attendees.length === 0 ? (
                <tr>
                  <td colspan={7} style="text-align:center;color:var(--muted);padding:32px;">
                    No orders found yet.
                  </td>
                </tr>
              ) : (
                props.attendees.map((a) => (
                  <tr>
                    <td>
                      <div style="font-weight:700;">{a.buyer_name}</div>
                      <div style="font-size:0.75rem;color:var(--muted);">{a.buyer_email}</div>
                    </td>
                    <td class="mono tabular">{a.buyer_phone}</td>
                    <td>
                      <div>{a.tier_name}</div>
                      <div class="tabular" style="font-size:0.75rem;color:var(--muted);">{formatInr(a.amount)}</div>
                    </td>
                    <td class="mono">{a.id}</td>
                    <td>
                      <span
                        class={`pill ${
                          a.payment_status === 'PAID'
                            ? 'pill-ok'
                            : a.payment_status === 'PENDING'
                              ? 'pill-warn'
                              : 'pill-danger'
                        }`}
                      >
                        {a.payment_status}
                      </span>
                      {a.utr_ref ? <div class="mono" style="font-size:0.72rem;color:var(--muted);margin-top:3px;">{a.utr_ref}</div> : null}
                    </td>
                    <td>
                      {a.checked_in ? (
                        <span class="pill pill-accent">IN • {a.checked_in_at?.slice(11, 19)}</span>
                      ) : (
                        <span style="color:var(--muted);font-size:0.8rem;">Not scanned</span>
                      )}
                    </td>
                    <td>
                      {a.payment_status === 'PENDING' ? (
                        <button
                          type="button"
                          class="btn btn-primary btn-sm tb-approve-order-btn"
                          data-order-id={a.id}
                        >
                          Approve
                        </button>
                      ) : (
                        <span style="color:var(--muted);">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AdminLayout>
  );
}

export function GateScannerPage(props: { event: EventRecord; authorized: boolean }) {
  return (
    <AdminLayout title={`Gate Scanner: ${props.event.title}`} hideNav script="/assets/scanner.js">
      <section
        id="tb-scanner-root"
        data-event-id={props.event.id}
        data-authorized={props.authorized ? 'true' : 'false'}
        style="min-height:100dvh;display:flex;flex-direction:column;background:#09090b;"
      >
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid var(--border);background:var(--surface);">
          <div>
            <div style="font-size:0.72rem;color:var(--accent);font-weight:800;letter-spacing:0.06em;">GATE SCANNER</div>
            <div style="font-weight:800;font-size:0.95rem;">{props.event.title}</div>
          </div>
          <a href={`/event/${props.event.id}/attendees`} class="btn btn-secondary btn-sm">
            Attendees
          </a>
        </div>

        {!props.authorized ? (
          <div class="container-narrow" style="padding-top:48px;">
            <div class="card card-pad">
              <h1 style="font-size:1.35rem;font-weight:900;margin:0 0 6px;">Enter Crew PIN</h1>
              <p style="color:var(--muted);font-size:0.88rem;margin:0 0 16px;">
                Ask the organizer for the 4-digit gate scanner PIN to unlock camera check-in.
              </p>
              <div id="tb-pin-error" class="alert alert-err" style="display:none;" />
              <form id="tb-crew-pin-form">
                <div class="field">
                  <input
                    id="tb-crew-pin-input"
                    type="password"
                    inputmode="numeric"
                    maxlength={8}
                    class="input mono"
                    placeholder="••••"
                    required
                    style="font-size:1.5rem;letter-spacing:0.35em;text-align:center;"
                  />
                </div>
                <button type="submit" class="btn btn-primary btn-block">
                  Unlock Gate Scanner
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div style="flex:1;display:flex;flex-direction:column;position:relative;padding:14px 16px;max-width:560px;width:100%;margin:0 auto;gap:12px;">
            <div style="position:relative;border-radius:20px;overflow:hidden;border:2px solid var(--border);background:#000;aspect-ratio:3/4;max-height:60dvh;">
              <video id="tb-scanner-video" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;" />
              <canvas id="tb-scanner-canvas" style="display:none;" />
              <div style="position:absolute;inset:18%;border:2px solid rgba(163,230,53,0.8);border-radius:16px;pointer-events:none;box-shadow:0 0 0 9999px rgba(0,0,0,0.35);" />
              <div
                id="tb-scanner-status-pill"
                class="pill pill-accent"
                style="position:absolute;top:12px;left:12px;background:rgba(9,9,11,0.85);"
              >
                Starting camera...
              </div>
            </div>

            <form id="tb-manual-scan-form" style="display:flex;gap:8px;">
              <input
                id="tb-manual-token"
                type="text"
                class="input mono"
                placeholder="Paste QR token (TB1....)"
              />
              <button type="submit" class="btn btn-primary" style="white-space:nowrap;">
                Verify
              </button>
            </form>

            <div id="tb-scan-log" style="font-size:0.8rem;color:var(--muted);text-align:center;">
              Point rear camera at attendee QR pass. Auto-verifies in &lt;200ms.
            </div>
          </div>
        )}

        <div
          id="tb-scan-flash"
          style="position:fixed;inset:0;z-index:80;display:none;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;"
        >
          <div id="tb-flash-badge" style="font-size:2.2rem;font-weight:900;letter-spacing:-0.02em;" />
          <div id="tb-flash-name" style="font-size:1.35rem;font-weight:800;margin-top:8px;" />
          <div id="tb-flash-meta" class="mono" style="font-size:0.95rem;margin-top:6px;opacity:0.9;" />
          <div id="tb-flash-latency" class="mono" style="margin-top:16px;padding:4px 12px;border-radius:999px;background:rgba(0,0,0,0.3);font-size:0.8rem;" />
        </div>
      </section>
    </AdminLayout>
  );
}
