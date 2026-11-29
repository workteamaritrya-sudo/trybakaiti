import { Hono } from 'hono';
import type { Env } from '../types';

export const mediaRoutes = new Hono<{ Bindings: Env }>();

const PRESET_POSTERS: Record<string, { bg1: string; bg2: string; accent: string; tag: string; headline: string; sub: string }> = {
  'mumbai-techno.svg': {
    bg1: '#09090b',
    bg2: '#3b0764',
    accent: '#a3e635',
    tag: 'MUMBAI • LOWER PAREL',
    headline: 'MIDNIGHT BAITHAK',
    sub: 'BOILER ROOM EDITION • 21:30 ONWARDS',
  },
  'blr-comedy.svg': {
    bg1: '#09090b',
    bg2: '#431407',
    accent: '#fb923c',
    tag: 'BENGALURU • INDIRANAGAR',
    headline: 'COMEDY CHAOS',
    sub: 'LATE NIGHT STANDUP & CROWDWORK',
  },
  'delhi-vinyl.svg': {
    bg1: '#09090b',
    bg2: '#042f2e',
    accent: '#2dd4bf',
    tag: 'NEW DELHI • HAUZ KHAS',
    headline: 'SUNSET VINYL',
    sub: 'ROOFTOP CHAI & ANALOG GROOVES',
  },
  'pune-indie.svg': {
    bg1: '#09090b',
    bg2: '#1e1b4b',
    accent: '#c084fc',
    tag: 'PUNE • KOREGAON PARK',
    headline: 'KP UNPLUGGED',
    sub: 'INDIE ACOUSTIC & SPOKEN WORD',
  },
  'goa-sunrise.svg': {
    bg1: '#09090b',
    bg2: '#450a0a',
    accent: '#facc15',
    tag: 'GOA • ANJUNA CLIFF',
    headline: 'DAWN HOUSE',
    sub: 'MELODIC SUNRISE SESSIONS',
  },
  'default-night.svg': {
    bg1: '#09090b',
    bg2: '#18181b',
    accent: '#a3e635',
    tag: 'TRYBAKAITI LIVE',
    headline: 'NO FILTER NIGHTS',
    sub: 'CURATED INDIAN EXPERIENCES',
  },
};

function renderPresetSvg(name: string): string {
  const p = PRESET_POSTERS[name] ?? PRESET_POSTERS['default-night.svg'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${p.bg1}"/>
      <stop offset="100%" stop-color="${p.bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="75%" cy="25%" r="55%">
      <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${p.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="1000" fill="url(#g)"/>
  <rect width="800" height="1000" fill="url(#glow)"/>
  <g opacity="0.14" stroke="#ffffff" stroke-width="1">
    <line x1="0" y1="200" x2="800" y2="200"/>
    <line x1="0" y1="500" x2="800" y2="500"/>
    <line x1="0" y1="800" x2="800" y2="800"/>
    <line x1="200" y1="0" x2="200" y2="1000"/>
    <line x1="600" y1="0" x2="600" y2="1000"/>
  </g>
  <circle cx="580" cy="260" r="140" fill="none" stroke="${p.accent}" stroke-width="2" stroke-opacity="0.45"/>
  <circle cx="580" cy="260" r="90" fill="none" stroke="${p.accent}" stroke-width="1.5" stroke-dasharray="8 8" stroke-opacity="0.6"/>
  <rect x="64" y="84" width="320" height="38" rx="19" fill="${p.accent}" fill-opacity="0.14" stroke="${p.accent}" stroke-opacity="0.5"/>
  <text x="84" y="109" fill="${p.accent}" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" letter-spacing="2">${p.tag}</text>
  <text x="64" y="740" fill="#fafafa" font-family="system-ui, -apple-system, sans-serif" font-size="62" font-weight="900" letter-spacing="-1">${p.headline}</text>
  <text x="64" y="795" fill="#d4d4d8" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600" letter-spacing="1.5">${p.sub}</text>
  <rect x="64" y="850" width="120" height="6" rx="3" fill="${p.accent}"/>
  <text x="64" y="920" fill="#71717a" font-family="monospace" font-size="18" font-weight="700">TRYBAKAITI.IN</text>
</svg>`;
}

mediaRoutes.get('/preset/:name', (c) => {
  const name = c.req.param('name');
  const svg = renderPresetSvg(name);
  return c.body(svg, 200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=86400',
  });
});

mediaRoutes.get('/*', async (c) => {
  const key = c.req.path.replace(/^\/media\//, '');
  if (!key || key.includes('..')) {
    return c.notFound();
  }

  if (!c.env.BUCKET) return c.notFound();
  const obj = await c.env.BUCKET.get(key);
  if (!obj) {
    return c.notFound();
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/octet-stream');
  }

  return new Response(obj.body, { headers });
});
