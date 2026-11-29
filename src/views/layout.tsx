import type { Child } from 'hono/jsx';

const GLOBAL_CSS = `
:root {
  --bg: #09090b;
  --surface: #121217;
  --surface-2: #18181f;
  --border: #27272f;
  --text: #fafafa;
  --muted: #a1a1aa;
  --accent: #a3e635;
  --accent-ink: #09090b;
  --warn: #fb923c;
  --danger: #ef4444;
  --ok: #22c55e;
  --radius: 16px;
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; line-height: 1.45; }
a { color: inherit; text-decoration: none; }
img { display: block; max-width: 100%; }
button, input, select { font: inherit; color: inherit; }
.tabular { font-variant-numeric: tabular-nums; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

.container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 16px; }
.container-narrow { width: 100%; max-width: 560px; margin: 0 auto; padding: 0 16px; }

.topbar {
  position: sticky; top: 0; z-index: 40;
  background: rgba(9, 9, 11, 0.85);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--border);
}
.topbar-inner {
  display: flex; align-items: center; justify-content: space-between;
  height: 60px; gap: 12px;
}
.brand {
  display: inline-flex; align-items: center; gap: 8px;
  font-weight: 800; font-size: 1.125rem; letter-spacing: -0.03em;
}
.brand-dot {
  width: 10px; height: 10px; border-radius: 999px; background: var(--accent);
  box-shadow: 0 0 14px rgba(163, 230, 53, 0.75);
}
.brand-tag {
  font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
  padding: 2px 7px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--border); color: var(--accent);
}
.nav-links { display: flex; align-items: center; gap: 8px; }
.nav-link {
  font-size: 0.875rem; font-weight: 600; color: var(--muted);
  padding: 8px 12px; border-radius: 10px; transition: background 0.15s, color 0.15s;
}
.nav-link:hover, .nav-link.active { color: var(--text); background: var(--surface-2); }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 10px 18px; border-radius: 12px; border: 1px solid transparent;
  font-weight: 700; font-size: 0.9375rem; cursor: pointer; transition: transform 0.1s, opacity 0.15s, background 0.15s;
}
.btn:active { transform: scale(0.98); }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary { background: var(--accent); color: var(--accent-ink); }
.btn-primary:hover { filter: brightness(1.06); }
.btn-secondary { background: var(--surface-2); color: var(--text); border-color: var(--border); }
.btn-secondary:hover { border-color: #3f3f4a; }
.btn-danger { background: rgba(239, 68, 68, 0.14); color: #fca5a5; border-color: rgba(239, 68, 68, 0.35); }
.btn-sm { min-height: 36px; padding: 6px 12px; font-size: 0.8125rem; border-radius: 10px; }
.btn-block { width: 100%; }

.card {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
}
.card-pad { padding: 18px; }
.pill {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 11px; border-radius: 999px; font-size: 0.75rem; font-weight: 700;
  background: var(--surface-2); border: 1px solid var(--border); color: var(--muted);
}
.pill-accent { background: rgba(163, 230, 53, 0.12); border-color: rgba(163, 230, 53, 0.35); color: var(--accent); }
.pill-warn { background: rgba(251, 146, 60, 0.14); border-color: rgba(251, 146, 60, 0.35); color: var(--warn); }
.pill-ok { background: rgba(34, 197, 94, 0.14); border-color: rgba(34, 197, 94, 0.35); color: #86efac; }
.pill-danger { background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.35); color: #fca5a5; }

.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
.label { font-size: 0.8125rem; font-weight: 600; color: var(--muted); }
.input {
  width: 100%; min-height: 46px; padding: 10px 14px; border-radius: 12px;
  background: var(--bg); border: 1px solid var(--border); color: var(--text);
  outline: none; transition: border-color 0.15s;
}
.input:focus { border-color: var(--accent); }

.chips { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0 10px; scrollbar-width: none; }
.chips::-webkit-scrollbar { display: none; }
.chip {
  flex: 0 0 auto; min-height: 38px; padding: 7px 15px; border-radius: 999px;
  background: var(--surface); border: 1px solid var(--border); color: var(--muted);
  font-size: 0.875rem; font-weight: 600; cursor: pointer;
}
.chip.active { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }

.grid-events {
  display: grid; grid-template-columns: repeat(1, minmax(0, 1fr)); gap: 16px;
}
@media (min-width: 640px) { .grid-events { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 960px) { .grid-events { grid-template-columns: repeat(3, minmax(0, 1fr)); } }

.event-card {
  overflow: hidden; display: flex; flex-direction: column;
  transition: transform 0.15s, border-color 0.15s;
}
.event-card:hover { transform: translateY(-2px); border-color: #3f3f4a; }
.poster-wrap { position: relative; aspect-ratio: 4/5; background: #18181f; overflow: hidden; }
.poster-wrap img { width: 100%; height: 100%; object-fit: cover; }
.poster-badge {
  position: absolute; top: 12px; left: 12px;
  background: rgba(9, 9, 11, 0.78); backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.14); color: #fff;
  padding: 4px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 700;
}
.poster-seats {
  position: absolute; bottom: 12px; right: 12px;
  background: rgba(9, 9, 11, 0.85); backdrop-filter: blur(8px);
  border: 1px solid rgba(163, 230, 53, 0.4); color: var(--accent);
  padding: 4px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 700;
}

.split-detail { display: grid; grid-template-columns: 1fr; gap: 20px; }
@media (min-width: 820px) {
  .split-detail { grid-template-columns: 380px 1fr; align-items: start; }
}

.tier-option {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 14px; border-radius: 14px; border: 1px solid var(--border); background: var(--bg);
  cursor: pointer; transition: border-color 0.15s, background 0.15s;
}
.tier-option.selected { border-color: var(--accent); background: rgba(163, 230, 53, 0.06); }
.tier-option.soldout { opacity: 0.45; cursor: not-allowed; }

.alert {
  padding: 12px 14px; border-radius: 12px; font-size: 0.875rem; font-weight: 600;
  border: 1px solid var(--border); background: var(--surface-2); margin-bottom: 14px;
}
.alert-err { background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.4); color: #fca5a5; }
.alert-ok { background: rgba(34, 197, 94, 0.12); border-color: rgba(34, 197, 94, 0.4); color: #86efac; }

.stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
@media (min-width: 720px) { .stats-grid { grid-template-columns: repeat(4, 1fr); } }
.stat-val { font-size: 1.5rem; font-weight: 800; letter-spacing: -0.02em; margin-top: 4px; }

.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
table { width: 100%; border-collapse: collapse; font-size: 0.875rem; text-align: left; }
th { padding: 12px 14px; color: var(--muted); font-weight: 600; border-bottom: 1px solid var(--border); white-space: nowrap; }
td { padding: 12px 14px; border-bottom: 1px solid rgba(39, 39, 47, 0.6); vertical-align: middle; }
tr:last-child td { border-bottom: none; }

.modal-backdrop {
  position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.82);
  display: none; align-items: center; justify-content: center; padding: 16px;
}
.modal-backdrop.open { display: flex; }
.modal-card { width: 100%; max-width: 380px; background: var(--surface); border: 1px solid var(--border); border-radius: 20px; padding: 20px; text-align: center; }

.footer { border-top: 1px solid var(--border); margin-top: 48px; padding: 24px 0 40px; color: var(--muted); font-size: 0.8125rem; }
.market-hero { min-height: 300px; display:flex; align-items:center; justify-content:space-between; gap:28px; padding:30px 0 36px; }
.hero-stamp { flex:0 0 168px; width:168px; height:168px; border-radius:50%; background:var(--accent); color:#09090b; display:flex; flex-direction:column; align-items:center; justify-content:center; transform:rotate(9deg); box-shadow:0 18px 60px rgba(163,230,53,.16); }
.hero-stamp span { font-size:3rem; line-height:1; font-weight:950; letter-spacing:-.08em; }
.hero-stamp small { font-size:.72rem; font-weight:800; text-transform:uppercase; letter-spacing:.08em; text-align:center; margin-top:5px; }
.discovery-tools { display:flex; flex-direction:column; gap:10px; margin:0 0 18px; }
.discovery-tools > .input { max-width:620px; min-height:54px; border-radius:16px; font-size:1rem; box-shadow:0 10px 35px rgba(0,0,0,.15); }
.empty-discovery { min-height:290px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:36px 20px; text-align:center; border:1px dashed #35353c; border-radius:20px; background:radial-gradient(ellipse at 50% 0%, rgba(163,230,53,.06), transparent 60%); }
.empty-icon { color:var(--accent); font-size:2.25rem; margin-bottom:10px; }
.empty-discovery .eyebrow { margin:0 0 7px; color:var(--accent); font-size:.7rem; font-weight:800; letter-spacing:.12em; }
.empty-discovery h2 { margin:0; font-size:1.45rem; letter-spacing:-.03em; }
.empty-discovery > p:last-child { color:var(--muted); max-width:390px; margin:8px 0 0; font-size:.9rem; }
.auth-shell { margin:34px auto 46px; padding:28px 24px; border:1px solid var(--border); border-radius:22px; background:linear-gradient(145deg, rgba(24,24,31,.96), rgba(13,13,17,.96)); box-shadow:0 24px 80px rgba(0,0,0,.22); }
.auth-shell h1 { margin:5px 0 8px; font-size:clamp(1.7rem,5vw,2.2rem); line-height:1.04; letter-spacing:-.045em; }
.auth-shell > p { color:var(--muted); margin:0 0 20px; font-size:.92rem; }
.auth-kicker { color:var(--accent); font-size:.68rem; font-weight:850; letter-spacing:.14em; }
.auth-divider { display:flex; align-items:center; gap:12px; margin:20px 0 14px; color:var(--muted); font-size:.66rem; font-weight:800; letter-spacing:.1em; }
.auth-divider:before,.auth-divider:after { content:""; height:1px; flex:1; background:var(--border); }
.auth-role-note { margin:16px 0 0 !important; font-size:.75rem !important; }
.auth-legacy { margin-top:14px; padding-top:12px; border-top:1px solid var(--border); color:var(--muted); font-size:.82rem; }
.auth-legacy summary { cursor:pointer; }
@media (max-width:600px) { .market-hero { min-height:250px; padding:24px 0 28px; } .hero-stamp { flex-basis:94px; width:94px; height:94px; } .hero-stamp span { font-size:2rem; } .hero-stamp small { font-size:.55rem; } .nav-links { gap:2px; } .nav-link { padding:8px; font-size:.78rem; } .auth-shell { padding:22px 18px; margin-top:20px; } }
`;

export function PublicLayout(props: {
  title: string;
  description?: string;
  canonicalPath?: string;
  imageUrl?: string;
  noIndex?: boolean;
  activeNav?: 'discover' | 'passes';
  adminUrl?: string;
  detectedCity?: string;
  script?: string;
  children: Child;
}) {
  const description = props.description || 'Discover live events across India and book tickets directly with zero booking or convenience fees. Your next great night out starts here.';
  const canonical = `https://trybakaiti.in${props.canonicalPath || '/'}`;
  const imageUrl = props.imageUrl;
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#09090b" />
        <title>{props.title}</title>
        <meta name="description" content={description} />
        <meta name="robots" content={props.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'} />
        <link rel="canonical" href={canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="TryBakaiti" />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={props.title} />
        <meta property="og:description" content={description} />
        {imageUrl ? <meta property="og:image" content={imageUrl} /> : null}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={props.title} />
        <meta name="twitter:description" content={description} />
        {imageUrl ? <meta name="twitter:image" content={imageUrl} /> : null}
        <style>{GLOBAL_CSS}</style>
      </head>
      <body>
        <header class="topbar">
          <div class="container topbar-inner">
            <a href="/" class="brand">
              <span class="brand-dot" />
              <span>TryBakaiti</span>
            </a>
            <nav class="nav-links">
              {props.detectedCity ? <span class="nav-link" aria-label="Approximate city from your connection" title="Approximate location">📍 {props.detectedCity}</span> : null}
              <a href="/" class={`nav-link ${props.activeNav === 'discover' ? 'active' : ''}`}>
                Explore
              </a>
              <a href="/account" class={`nav-link ${props.activeNav === 'passes' ? 'active' : ''}`}>
                My tickets
              </a>
            </nav>
          </div>
        </header>
        <main>{props.children}</main>
        <footer class="footer">
          <div class="container" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:18px;">
            <div style="max-width:420px;">
              <a href="/" class="brand"><span class="brand-dot" /><span>TryBakaiti</span></a>
              <p style="margin:8px 0 0;">Find your people, find your plans. Book live experiences across India with zero booking fees.</p>
            </div>
            <nav aria-label="Footer" style="display:flex;gap:18px;align-items:start;flex-wrap:wrap;">
              <a href="/">Explore events</a>
              <a href="/account">My tickets</a>
              <a href="mailto:bookings@trybakaiti.in">Contact</a>
            </nav>
            <div style="width:100%;border-top:1px solid var(--border);padding-top:14px;">© {new Date().getFullYear()} TryBakaiti · Made for memorable plans across India.</div>
          </div>
        </footer>
        {props.script ? <script src={props.script} defer /> : null}
      </body>
    </html>
  );
}

export function AdminLayout(props: {
  title: string;
  organizerEmail?: string;
  publicUrl?: string;
  script?: string;
  hideNav?: boolean;
  children: Child;
}) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#09090b" />
        <title>{props.title}</title>
        <style>{GLOBAL_CSS}</style>
      </head>
      <body>
        {!props.hideNav ? (
          <header class="topbar">
            <div class="container topbar-inner">
              <a href="/dashboard" class="brand">
                <span class="brand-dot" />
                <span>TryBakaiti</span>
                <span class="brand-tag">Admin</span>
              </a>
              <nav class="nav-links">
                <a href="/dashboard" class="nav-link">
                  Dashboard
                </a>
                <a href="/create" class="btn btn-primary btn-sm">
                  + Create Event
                </a>
                {props.organizerEmail ? (
                  <button type="button" id="tb-logout-btn" class="btn btn-secondary btn-sm">
                    Logout
                  </button>
                ) : null}
              </nav>
            </div>
          </header>
        ) : null}
        <main>{props.children}</main>
        {props.script ? <script src={props.script} defer /> : null}
      </body>
    </html>
  );
}
