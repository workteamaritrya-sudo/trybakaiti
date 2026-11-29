import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from './types';
import { publicApiRoutes } from './routes/api-public';
import { adminApiRoutes } from './routes/api-admin';
import { mediaRoutes } from './routes/media';
import {
  getEventAttendees,
  getEventById,
  getEventBySlug,
  getCustomerById,
  getOrderDetails,
  getOrganizerById,
  getOrganizerDashboard,
  listActiveCities,
  listLiveEvents,
  releaseExpiredPendingOrders,
} from './lib/db';
import { getAuthenticatedCustomer, getAuthenticatedOrganizer, isAuthorizedScanner } from './lib/auth';
import {
  CheckoutPage,
  CustomerAuthPage,
  DiscoveryFeedPage,
  EventDetailPage,
  MyPassesPage,
} from './views/public';
import {
  AdminAttendeesPage,
  AdminCreateEventPage,
  AdminDashboardPage,
  AdminLoginPage,
  GateScannerPage,
} from './views/admin';

const app = new Hono<{ Bindings: Env }>();

function getHostInfo(c: Context<{ Bindings: Env }>) {
  const url = new URL(c.req.url);
  const hostHeader = (c.req.header('x-forwarded-host') || c.req.header('host') || url.host).toLowerCase();
  const hostname = hostHeader.split(':')[0];
  const adminHost = (c.env.ADMIN_HOST || 'admin.trybakaiti.in').toLowerCase();
  const publicHost = (c.env.PUBLIC_HOST || 'trybakaiti.in').toLowerCase();

  const isAdminHost = hostname === adminHost || hostname.startsWith('admin.');
  const isPublicHost = hostname === publicHost || hostname === `www.${publicHost}`;
  const isLocalOrPreview = !isAdminHost && !isPublicHost;

  const publicOrigin = isLocalOrPreview ? '' : `https://${publicHost}`;
  const adminOrigin = isLocalOrPreview ? '' : `https://${adminHost}`;

  return { hostname, isAdminHost, isPublicHost, isLocalOrPreview, publicOrigin, adminOrigin, url };
}

// Health check
app.get('/health', (c) => c.json({ ok: true, service: 'trybakaiti-edge' }));

app.get('/robots.txt', (c) => {
  c.header('Cache-Control', 'public, max-age=3600');
  c.header('Content-Type', 'text/plain; charset=utf-8');
  return c.body('User-agent: *\nAllow: /\nDisallow: /checkout/\nDisallow: /account\nDisallow: /login\nDisallow: /signup\nDisallow: /my-passes\nDisallow: /dashboard\nDisallow: /create\nDisallow: /event/\nDisallow: /scan/\nSitemap: https://trybakaiti.in/sitemap.xml\n');
});

app.get('/sitemap.xml', async (c) => {
  const events = await listLiveEvents(c.env.DB, 'all');
  const urls = [
    '<url><loc>https://trybakaiti.in/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>',
    ...events.map((event) => `<url><loc>https://trybakaiti.in/e/${encodeURIComponent(event.slug)}</loc><lastmod>${new Date(event.created_at).toISOString().slice(0, 10)}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`),
  ];
  c.header('Cache-Control', 'public, max-age=300, s-maxage=300');
  c.header('Content-Type', 'application/xml; charset=utf-8');
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
});

// Media & APIs
app.route('/media', mediaRoutes);
app.route('/api', publicApiRoutes);
app.route('/api', adminApiRoutes);

// --- Admin Portal Pages (admin.trybakaiti.in) ---

app.get('/login', async (c) => {
  const host = getHostInfo(c);
  if (!host.isAdminHost && host.isPublicHost) {
    const session = await getAuthenticatedCustomer(c);
    if (session) return c.redirect('/account', 302);
    const requestedNext = c.req.query('next') || '/account';
    const nextUrl = requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : '/account';
    return c.html(<CustomerAuthPage nextUrl={nextUrl} mode={c.req.query('mode')} />);
  }
  const sess = await getAuthenticatedOrganizer(c);
  if (sess) {
    return c.redirect('/dashboard', 302);
  }
  return c.html(<AdminLoginPage />);
});

app.get('/signup', (c) => c.redirect('/login?mode=register', 302));

app.get('/account', async (c) => {
  const host = getHostInfo(c);
  if (host.isAdminHost) return c.redirect(`${host.publicOrigin}/account`, 302);
  const session = await getAuthenticatedCustomer(c);
  const customer = session ? await getCustomerById(c.env.DB, session.sub) : null;
  if (!customer) return c.redirect('/login?next=%2Faccount', 302);
  return c.html(<MyPassesPage customer={customer} adminUrl={host.adminOrigin ? `${host.adminOrigin}/dashboard` : '/dashboard'} />);
});

app.get('/dashboard', async (c) => {
  const host = getHostInfo(c);
  if (host.isPublicHost) {
    return c.redirect(`${host.adminOrigin}/dashboard`, 302);
  }
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.redirect('/login', 302);

  const organizer = await getOrganizerById(c.env.DB, sess.sub);
  if (!organizer) return c.redirect('/login', 302);

  const dashboard = await getOrganizerDashboard(c.env.DB, organizer.id);
  return c.html(
    <AdminDashboardPage
      organizer={organizer}
      totals={dashboard.totals}
      events={dashboard.events}
      publicOrigin={host.publicOrigin}
    />,
  );
});

app.get('/create', async (c) => {
  const host = getHostInfo(c);
  if (host.isPublicHost) {
    return c.redirect(`${host.adminOrigin}/create`, 302);
  }
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.redirect('/login', 302);

  const organizer = await getOrganizerById(c.env.DB, sess.sub);
  if (!organizer) return c.redirect('/login', 302);

  return c.html(<AdminCreateEventPage organizer={organizer} />);
});

app.get('/event/:id/attendees', async (c) => {
  const host = getHostInfo(c);
  if (host.isPublicHost) {
    return c.redirect(`${host.adminOrigin}${host.url.pathname}`, 302);
  }
  const sess = await getAuthenticatedOrganizer(c);
  if (!sess) return c.redirect('/login', 302);

  const organizer = await getOrganizerById(c.env.DB, sess.sub);
  if (!organizer) return c.redirect('/login', 302);

  const eventId = c.req.param('id');
  const data = await getEventAttendees(c.env.DB, eventId, organizer.id);
  if (!data) return c.text('Event not found or access denied', 404);

  return c.html(
    <AdminAttendeesPage
      organizer={organizer}
      event={data.event}
      attendees={data.attendees}
      publicOrigin={host.publicOrigin}
    />,
  );
});

app.get('/scan/:eventId', async (c) => {
  const host = getHostInfo(c);
  if (host.isPublicHost) {
    return c.redirect(`${host.adminOrigin}${host.url.pathname}`, 302);
  }
  const eventId = c.req.param('eventId');
  const event = await getEventById(c.env.DB, eventId);
  if (!event) return c.text('Event not found', 404);

  const authorized = await isAuthorizedScanner(c, eventId);
  return c.html(<GateScannerPage event={event} authorized={authorized} />);
});

// --- Public User App Pages (trybakaiti.in) ---

app.get('/', async (c) => {
  const host = getHostInfo(c);
  if (host.isAdminHost) {
    const sess = await getAuthenticatedOrganizer(c);
    return c.redirect(sess ? '/dashboard' : '/login', 302);
  }

  const requestedCity = c.req.query('city') || 'all';
  const q = c.req.query('q') || '';
  const cities = await listActiveCities(c.env.DB);
  const edgeCity = (c.req.raw as Request & { cf?: { city?: string } }).cf?.city?.trim();
  const matchedEdgeCity = edgeCity && cities.find((city) => city.toLowerCase() === edgeCity.toLowerCase());
  const city = requestedCity === 'all' && matchedEdgeCity ? matchedEdgeCity : requestedCity;
  const events = await listLiveEvents(c.env.DB, city, q);

  return c.html(
    <DiscoveryFeedPage
      events={events}
      cities={cities}
      selectedCity={city}
      searchQuery={q}
      adminUrl={host.adminOrigin ? `${host.adminOrigin}/dashboard` : '/dashboard'}
      detectedCity={edgeCity || undefined}
    />,
  );
});

app.get('/e/:slug', async (c) => {
  const host = getHostInfo(c);
  if (host.isAdminHost) {
    return c.redirect(`${host.publicOrigin}/e/${c.req.param('slug')}`, 302);
  }

  const event = await getEventBySlug(c.env.DB, c.req.param('slug'));
  if (!event) {
    return c.html(
      <div style="background:#09090b;color:#fafafa;font-family:sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;">
        <h1>Event not found</h1>
        <a href="/" style="color:#a3e635;">← Back to TryBakaiti events</a>
      </div>,
      404,
    );
  }

  return c.html(
    <EventDetailPage
      event={event}
      customerSignedIn={Boolean(await getAuthenticatedCustomer(c))}
      adminUrl={host.adminOrigin ? `${host.adminOrigin}/dashboard` : '/dashboard'}
    />,
  );
});

app.get('/checkout/:orderId', async (c) => {
  const host = getHostInfo(c);
  if (host.isAdminHost) {
    return c.redirect(`${host.publicOrigin}/checkout/${c.req.param('orderId')}`, 302);
  }

  const details = await getOrderDetails(c.env.DB, c.req.param('orderId'));
  if (!details) {
    return c.text('Order not found', 404);
  }

  return c.html(
    <CheckoutPage
      details={details}
      allowDemoVerify={c.env.ALLOW_DEMO_UPI_VERIFY === 'true'}
      adminUrl={host.adminOrigin ? `${host.adminOrigin}/dashboard` : '/dashboard'}
    />,
  );
});

app.get('/my-passes', (c) => {
  const host = getHostInfo(c);
  return c.redirect(`${host.publicOrigin}/account`, 302);
});

// Fallback for static assets when invoked directly
app.get('/assets/*', async (c) => {
  if (c.env.ASSETS) {
    return await c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
    const released = await releaseExpiredPendingOrders(env.DB, 15);
    if (released > 0) {
      console.log(`[TryBakaiti Cron] Released ${released} expired unpaid seat locks.`);
    }
  },
};

export { app };
