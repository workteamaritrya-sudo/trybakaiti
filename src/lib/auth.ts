import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { CustomerAccount, Env, SessionPayload } from '../types';
import {
  generateOtp,
  hashOtp,
  signCrewToken,
  signSessionToken,
  verifyCrewToken,
  verifySessionToken,
} from './crypto';
import { getEventById, upsertOrganizerByEmail } from './db';

export const SESSION_COOKIE = 'tb_session';
export const CUSTOMER_SESSION_COOKIE = 'tb_customer_session';
export const crewCookieName = (eventId: string) => `tb_crew_${eventId}`;

function isHttpsRequest(c: Context): boolean {
  const url = new URL(c.req.url);
  return url.protocol === 'https:';
}

export async function getAuthenticatedOrganizer(
  c: Context<{ Bindings: Env }>,
): Promise<SessionPayload | null> {
  const raw = getCookie(c, SESSION_COOKIE);
  if (!raw) return null;
  return await verifySessionToken(c.env.SIGNING_SECRET, raw);
}

export async function getAuthenticatedCustomer(
  c: Context<{ Bindings: Env }>,
): Promise<SessionPayload | null> {
  const raw = getCookie(c, CUSTOMER_SESSION_COOKIE);
  if (!raw) return null;
  return await verifySessionToken(c.env.SIGNING_SECRET, raw);
}

export async function setCustomerSessionCookie(
  c: Context<{ Bindings: Env }>,
  customer: CustomerAccount,
): Promise<void> {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const token = await signSessionToken(c.env.SIGNING_SECRET, {
    sub: customer.id, email: customer.email, name: customer.name, exp,
  });
  setCookie(c, CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
}

export function clearCustomerSessionCookie(c: Context): void {
  deleteCookie(c, CUSTOMER_SESSION_COOKIE, { path: '/' });
}

export async function setOrganizerSessionCookie(
  c: Context<{ Bindings: Env }>,
  organizer: { id: string; email: string; name: string },
): Promise<void> {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const token = await signSessionToken(c.env.SIGNING_SECRET, {
    sub: organizer.id,
    email: organizer.email,
    name: organizer.name,
    exp,
  });

  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
}

export function clearOrganizerSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function setCrewSessionCookie(
  c: Context<{ Bindings: Env }>,
  eventId: string,
): Promise<void> {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const token = await signCrewToken(c.env.SIGNING_SECRET, { eventId, exp });

  setCookie(c, crewCookieName(eventId), token, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: 24 * 60 * 60,
  });
}

export async function isAuthorizedScanner(
  c: Context<{ Bindings: Env }>,
  eventId: string,
): Promise<boolean> {
  const crewRaw = getCookie(c, crewCookieName(eventId));
  if (crewRaw && (await verifyCrewToken(c.env.SIGNING_SECRET, crewRaw, eventId))) {
    return true;
  }

  const org = await getAuthenticatedOrganizer(c);
  if (!org) return false;

  const event = await getEventById(c.env.DB, eventId);
  return Boolean(event && event.organizer_id === org.sub);
}

export async function requestEmailOtp(
  env: Env,
  email: string,
): Promise<{ ok: true; devOtp?: string; deliveredVia: 'resend' | 'dev' }> {
  const normalized = email.trim().toLowerCase();
  const code = generateOtp();
  const codeHash = await hashOtp(env.SIGNING_SECRET, normalized, code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO otp_codes (email, code_hash, expires_at, attempts, created_at)
     VALUES (?1, ?2, ?3, 0, ?4)
     ON CONFLICT(email) DO UPDATE SET
       code_hash = excluded.code_hash,
       expires_at = excluded.expires_at,
       attempts = 0,
       created_at = excluded.created_at`,
  )
    .bind(normalized, codeHash, expiresAt, new Date().toISOString())
    .run();

  if (env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || 'TryBakaiti <auth@trybakaiti.in>',
        to: [normalized],
        subject: `${code} is your TryBakaiti Admin login OTP`,
        html: `<div style="font-family:sans-serif;background:#09090b;color:#fafafa;padding:24px;border-radius:12px;">
          <h2 style="margin:0 0 8px;">TryBakaiti Organizer Login</h2>
          <p style="color:#a1a1aa;margin:0 0 16px;">Use this one-time code within 10 minutes:</p>
          <div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#a3e635;">${code}</div>
        </div>`,
      }),
    });
    if (res.ok) {
      return {
        ok: true,
        deliveredVia: 'resend',
        ...(env.DEV_SHOW_OTP === 'true' ? { devOtp: code } : {}),
      };
    }
  }

  console.log(`[TryBakaiti DEV OTP] ${normalized} -> ${code}`);
  return {
    ok: true,
    deliveredVia: 'dev',
    ...(env.DEV_SHOW_OTP === 'true' ? { devOtp: code } : {}),
  };
}

export async function verifyEmailOtp(
  env: Env,
  email: string,
  code: string,
  name?: string,
): Promise<
  | { ok: true; organizer: Awaited<ReturnType<typeof upsertOrganizerByEmail>> }
  | { ok: false; message: string }
> {
  const normalized = email.trim().toLowerCase();
  const row = await env.DB.prepare(`SELECT * FROM otp_codes WHERE email = ?1`)
    .bind(normalized)
    .first<{ email: string; code_hash: string; expires_at: string; attempts: number }>();

  if (!row) {
    return { ok: false, message: 'No OTP requested for this email. Please request a new code.' };
  }
  if (row.attempts >= 5) {
    return { ok: false, message: 'Too many invalid attempts. Please request a new OTP.' };
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, message: 'OTP expired. Please request a new code.' };
  }

  const submittedHash = await hashOtp(env.SIGNING_SECRET, normalized, code);
  if (submittedHash !== row.code_hash) {
    await env.DB.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?1`)
      .bind(normalized)
      .run();
    return { ok: false, message: 'Incorrect OTP code. Please try again.' };
  }

  await env.DB.prepare(`DELETE FROM otp_codes WHERE email = ?1`).bind(normalized).run();
  const organizer = await upsertOrganizerByEmail(env.DB, normalized, name);
  return { ok: true, organizer };
}
