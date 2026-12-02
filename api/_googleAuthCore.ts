import crypto from 'node:crypto';

const EPHEMERAL_STATE_SECRET = crypto.randomBytes(32).toString('hex');

function getStateSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || EPHEMERAL_STATE_SECRET;
}

export function getAppBaseUrl(reqOrigin?: string): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured.startsWith('http') && !configured.includes('MY_APP_URL')) {
    return configured;
  }
  if (reqOrigin && reqOrigin.startsWith('http')) {
    return reqOrigin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function createSignedState(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const ts = Date.now().toString(36);
  const payload = `${nonce}.${ts}`;
  const sig = crypto.createHmac('sha256', getStateSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifySignedState(state: string): boolean {
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, ts, sig] = parts;
  if (!nonce || !ts || !sig) return false;
  const expected = crypto
    .createHmac('sha256', getStateSecret())
    .update(`${nonce}.${ts}`)
    .digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  if (!crypto.timingSafeEqual(a, b)) return false;

  const createdMs = parseInt(ts, 36);
  if (!Number.isFinite(createdMs)) return false;
  // State valid for 15 minutes
  return Date.now() - createdMs < 15 * 60 * 1000;
}

export function buildGoogleAuthUrl(reqOrigin?: string): {
  configured: boolean;
  url?: string;
  callbackUrl: string;
} {
  const baseUrl = getAppBaseUrl(reqOrigin);
  const callbackUrl = `${baseUrl}/auth/callback`;
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret) {
    return { configured: false, callbackUrl };
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state: createSignedState(),
  });

  return {
    configured: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    callbackUrl,
  };
}

export async function exchangeGoogleAuthCode(
  code: string,
  reqOrigin?: string
): Promise<{ id: string; email: string; full_name: string } | { error: string }> {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return { error: 'Google OAuth belum dikonfigurasi di server.' };
  }

  const callbackUrl = `${getAppBaseUrl(reqOrigin)}/auth/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    return { error: 'Gagal menukar kode otorisasi Google.' };
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return { error: 'Access token Google tidak diterima.' };
  }

  const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userRes.ok) {
    return { error: 'Gagal membaca profil akun Google.' };
  }

  const profile = (await userRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
  };

  if (!profile.sub || !profile.email) {
    return { error: 'Data email Google tidak tersedia.' };
  }

  return {
    id: `google-${profile.sub}`,
    email: profile.email,
    full_name: profile.name || profile.email.split('@')[0],
  };
}
