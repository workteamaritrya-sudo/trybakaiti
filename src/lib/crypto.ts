import type { CrewSessionPayload, SessionPayload } from '../types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usages,
  );
}

export async function signHmac(secret: string, payload: string): Promise<string> {
  const key = await importHmacKey(secret, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

export async function verifyHmac(secret: string, payload: string, signature: string): Promise<boolean> {
  try {
    const key = await importHmacKey(secret, ['verify']);
    const sigBytes = fromBase64Url(signature);
    return await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(payload));
  } catch {
    return false;
  }
}

export function randomToken(byteLength = 8): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomToken(9)}`;
}

export function generateOrderId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `TB-${code}`;
}

export function generatePin(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(1000 + (bytes[0] % 9000));
}

export function generateOtp(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return base || 'event';
}

export async function hashOtp(secret: string, email: string, code: string): Promise<string> {
  const data = encoder.encode(`${secret}:${email.toLowerCase().trim()}:${code.trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(digest));
}

const PASSWORD_HASH_ITERATIONS = 210_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_HASH_ITERATIONS },
    material,
    256,
  );
  return `pbkdf2-sha256$${PASSWORD_HASH_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [scheme, iterationText, saltText, digestText] = encoded.split('$');
  const iterations = Number(iterationText);
  if (scheme !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations < 100_000 || iterations > 500_000 || !saltText || !digestText) return false;
  try {
    const salt = fromBase64Url(saltText);
    const expected = fromBase64Url(digestText);
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      material,
      expected.length * 8,
    ));
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

/**
 * Generates a compact, cryptographically signed QR ticket payload:
 * TB1.<orderId>.<eventId>.<nonce>.<hmac_sig>
 */
export async function generateQrToken(secret: string, orderId: string, eventId: string): Promise<string> {
  const nonce = randomToken(6);
  const body = `TB1.${orderId}.${eventId}.${nonce}`;
  const sig = await signHmac(secret, body);
  // 22-char prefix of base64url SHA-256 HMAC (~132 bits) keeps QR density low & fast to scan in dim light
  return `${body}.${sig.slice(0, 22)}`;
}

export async function verifyQrToken(
  secret: string,
  token: string,
  expectedEventId?: string,
): Promise<{ valid: boolean; orderId?: string; eventId?: string; reason?: string }> {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 5 || parts[0] !== 'TB1') {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }
  const [, orderId, eventId, nonce, providedSig] = parts;
  if (!orderId || !eventId || !nonce || !providedSig) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }
  if (expectedEventId && eventId !== expectedEventId) {
    return { valid: false, orderId, eventId, reason: 'WRONG_EVENT' };
  }

  const body = `TB1.${orderId}.${eventId}.${nonce}`;
  const expectedFullSig = await signHmac(secret, body);
  const expectedPrefix = expectedFullSig.slice(0, 22);

  if (providedSig.length !== expectedPrefix.length) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  // Constant-time string comparison
  let diff = 0;
  for (let i = 0; i < expectedPrefix.length; i++) {
    diff |= providedSig.charCodeAt(i) ^ expectedPrefix.charCodeAt(i);
  }
  if (diff !== 0) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  return { valid: true, orderId, eventId };
}

export async function signSessionToken(secret: string, payload: SessionPayload): Promise<string> {
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await signHmac(secret, `sess.${encoded}`);
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(secret: string, token: string): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!(await verifyHmac(secret, `sess.${encoded}`, sig))) return null;
  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(encoded))) as SessionPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function signCrewToken(secret: string, payload: CrewSessionPayload): Promise<string> {
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await signHmac(secret, `crew.${encoded}`);
  return `${encoded}.${sig}`;
}

export async function verifyCrewToken(
  secret: string,
  token: string,
  expectedEventId: string,
): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!(await verifyHmac(secret, `crew.${encoded}`, sig))) return false;
  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(encoded))) as CrewSessionPayload;
    return parsed.eventId === expectedEventId && parsed.exp > Date.now();
  } catch {
    return false;
  }
}
