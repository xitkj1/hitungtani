import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { DbNotConfiguredError, getMemoryDb, getPostgresClient } from './_db.ts';

const scryptAsync = promisify(crypto.scrypt);
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
export const SESSION_COOKIE_NAME = 'th_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

export interface SessionUser {
  id: string;
  username: string;
  email: string;
  full_name: string;
}

interface SessionTokenPayload {
  uid: string;
  username: string;
  email: string;
  full_name: string;
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.MIDTRANS_SERVER_KEY ||
    process.env.VERCEL_PROJECT_ID ||
    process.env.APP_URL ||
    EPHEMERAL_SESSION_SECRET
  );
}

export function normalizeUsername(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(cleaned)) {
    throw new Error(
      'Username harus 3-32 karakter, diawali huruf/angka, dan hanya boleh huruf kecil, angka, titik, garis bawah, atau tanda hubung.'
    );
  }
  return cleaned;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  const expectedBuf = Buffer.from(hex, 'hex');
  const actualBuf = (await scryptAsync(password, salt, expectedBuf.length)) as Buffer;
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function signSessionToken(user: SessionUser): string {
  const payload: SessionTokenPayload = {
    uid: user.id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): SessionUser | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed?.uid || !parsed?.username || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      id: parsed.uid,
      username: parsed.username,
      email: parsed.email || `${parsed.username}@akun.tanihitung.id`,
      full_name: parsed.full_name || parsed.username,
    };
  } catch {
    return null;
  }
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const val = headers[name.toLowerCase()] ?? headers[name];
  if (Array.isArray(val)) return val[0];
  return val;
}

export function isHttpsRequest(headers: Record<string, string | string[] | undefined>): boolean {
  const proto = getHeaderValue(headers, 'x-forwarded-proto') || '';
  if (proto.toLowerCase().includes('https')) return true;
  if (process.env.VERCEL === '1') return true;
  const origin = getHeaderValue(headers, 'origin') || '';
  return origin.startsWith('https://');
}

export function buildSessionCookie(token: string, isHttps: boolean): string {
  const securityAttrs = isHttps
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${SESSION_MAX_AGE_SEC}${securityAttrs}`;
}

export function buildClearSessionCookie(isHttps: boolean): string {
  const securityAttrs = isHttps
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0${securityAttrs}`;
}

export function verifySessionFromHeaders(
  authHeader: string | undefined,
  cookieHeader: string | undefined
): SessionUser | null {
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer && !bearer.startsWith('sandbox:')) {
    const fromBearer = verifySessionToken(bearer);
    if (fromBearer) return fromBearer;
  }
  const cookieToken = parseCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  return verifySessionToken(cookieToken);
}

export function isCsrfProtectedMutationValid(
  headers: Record<string, string | string[] | undefined>
): boolean {
  const authHeader = getHeaderValue(headers, 'authorization');
  if (authHeader?.startsWith('Bearer ')) return true;
  const customHeader = getHeaderValue(headers, 'x-requested-with');
  if (customHeader === 'TaniHitung') return true;

  const origin = getHeaderValue(headers, 'origin');
  const host = getHeaderValue(headers, 'x-forwarded-host') || getHeaderValue(headers, 'host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function registerUserAccount(input: {
  username: string;
  password: string;
  fullName?: string;
}): Promise<{ status: number; user?: SessionUser; token?: string; error?: string }> {
  let username: string;
  try {
    username = normalizeUsername(input.username);
  } catch (err) {
    return { status: 400, error: err instanceof Error ? err.message : 'Username tidak valid.' };
  }

  const password = input.password || '';
  if (password.length < 6 || password.length > 128) {
    return { status: 400, error: 'Password harus 6 sampai 128 karakter.' };
  }

  const cleanName = (input.fullName?.trim() || username).slice(0, 120);
  const email = `${username}@akun.tanihitung.id`;
  const passwordHash = await hashPassword(password);
  const userId = `usr_${crypto.randomUUID().replace(/-/g, '')}`;

  try {
    const sql = await getPostgresClient();
    if (sql) {
      const existing = await sql`SELECT id FROM th_users WHERE username = ${username} LIMIT 1`;
      if (existing.length > 0) {
        return { status: 409, error: 'Username sudah terdaftar. Silakan masuk lewat tab Masuk.' };
      }

      await sql`
        INSERT INTO th_users (id, username, full_name, email, password_hash)
        VALUES (${userId}, ${username}, ${cleanName}, ${email}, ${passwordHash})
      `;
    } else {
      const mem = getMemoryDb();
      if (mem.usersByUsername.has(username)) {
        return { status: 409, error: 'Username sudah terdaftar. Silakan masuk lewat tab Masuk.' };
      }
      const rec = {
        id: userId,
        username,
        full_name: cleanName,
        email,
        password_hash: passwordHash,
        created_at: new Date().toISOString(),
      };
      mem.usersByUsername.set(username, rec);
      mem.usersById.set(userId, rec);
    }

    const user: SessionUser = { id: userId, username, email, full_name: cleanName };
    const token = signSessionToken(user);
    return { status: 201, user, token };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('unique') || msg.toLowerCase().includes('duplicate')) {
      return { status: 409, error: 'Username sudah terdaftar. Silakan masuk lewat tab Masuk.' };
    }
    console.error('Register error:', err);
    return { status: 500, error: 'Gagal mendaftarkan akun. Coba beberapa saat lagi.' };
  }
}

export async function loginUserAccount(input: {
  username: string;
  password: string;
}): Promise<{ status: number; user?: SessionUser; token?: string; error?: string }> {
  let username: string;
  try {
    username = normalizeUsername(input.username);
  } catch (err) {
    return { status: 400, error: err instanceof Error ? err.message : 'Username tidak valid.' };
  }

  const password = input.password || '';
  if (!password || password.length < 6) {
    return { status: 400, error: 'Username atau password salah.' };
  }

  try {
    const sql = await getPostgresClient();
    let row:
      | { id: string; username: string; full_name: string; email: string; password_hash: string }
      | undefined;

    if (sql) {
      const rows = await sql`
        SELECT id, username, full_name, email, password_hash
        FROM th_users
        WHERE username = ${username}
        LIMIT 1
      `;
      if (rows.length > 0) {
        const r = rows[0] as Record<string, unknown>;
        row = {
          id: String(r.id),
          username: String(r.username),
          full_name: String(r.full_name),
          email: String(r.email),
          password_hash: String(r.password_hash),
        };
      }
    } else {
      row = getMemoryDb().usersByUsername.get(username);
    }

    if (!row) {
      return { status: 401, error: 'Username atau password salah.' };
    }

    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) {
      return { status: 401, error: 'Username atau password salah.' };
    }

    const user: SessionUser = {
      id: row.id,
      username: row.username,
      email: row.email,
      full_name: row.full_name,
    };
    const token = signSessionToken(user);
    return { status: 200, user, token };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('Login error:', err);
    return { status: 500, error: 'Gagal memverifikasi akun. Coba beberapa saat lagi.' };
  }
}
