import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type PlanCode = 'monthly' | 'season';

export interface PlanDefinition {
  code: PlanCode;
  name: string;
  amount: number;
  durationDays: number;
}

export const PLAN_CATALOG: Record<PlanCode, PlanDefinition> = {
  monthly: {
    code: 'monthly',
    name: 'Paket Bulanan (TaniHitung Pro)',
    amount: 29000,
    durationDays: 30,
  },
  season: {
    code: 'season',
    name: 'Paket Musim Tanam (6 Bulan)',
    amount: 99000,
    durationDays: 180,
  },
};

export interface PaymentTxRecord {
  id: string;
  user_id: string;
  order_id: string;
  plan_purchased: string;
  amount: number;
  status: 'pending' | 'paid' | 'failed' | 'expired';
  gateway_ref: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface SubscriptionRecord {
  user_id: string;
  plan_tier: 'free' | 'pro' | 'poktan';
  valid_until: string | null;
  updated_at: string;
}

// Server-side in-memory store used strictly when Supabase service role env is not configured
const sandboxTransactions = new Map<string, PaymentTxRecord>();
const sandboxSubscriptions = new Map<string, SubscriptionRecord>();

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

function createAdminClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function decodeJwtPart(segment: string): Record<string, unknown> | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchFirebaseCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public keys');
  }
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + 60 * 60 * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string; name?: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  if (!header || !payload) return null;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

  const projectId = 'sincere-machine-24cnq';
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

  try {
    const certs = await fetchFirebaseCerts();
    const pem = certs[header.kid];
    if (!pem) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const sigBuf = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (!verifier.verify(pem, sigBuf)) return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

function getSafeUserIdFromSandboxHeader(authHeader?: string, bodyUserId?: string): string | null {
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const candidate = token.startsWith('sandbox:') ? token.slice(8) : bodyUserId || '';
  if (!candidate || !/^[a-zA-Z0-9_-]{3,80}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

function isProductionMidtrans(): boolean {
  return process.env.MIDTRANS_IS_PRODUCTION === 'true';
}

function generateDeterministicVa(orderId: string): string {
  const hash = crypto.createHash('sha256').update(orderId).digest('hex');
  const digits = hash.replace(/[a-f]/g, (c) => String((c.charCodeAt(0) - 97) % 10));
  return `8808${digits.slice(0, 12)}`;
}

const EPHEMERAL_COOKIE_SECRET = crypto.randomBytes(32).toString('hex');
const SANDBOX_COOKIE_NAME = 'th_sandbox_state';

function getCookieSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.MIDTRANS_SERVER_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VERCEL_PROJECT_ID ||
    process.env.APP_URL ||
    EPHEMERAL_COOKIE_SECRET
  );
}

interface SignedSandboxCookiePayload {
  subscription: SubscriptionRecord;
  transactions: PaymentTxRecord[];
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function decodeSignedSandboxCookie(cookieHeader?: string): SignedSandboxCookiePayload | null {
  const raw = parseCookieValue(cookieHeader, SANDBOX_COOKIE_NAME);
  if (!raw) return null;
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  const encoded = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getCookieSecret()).update(encoded).digest('base64url');
  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSandboxCookiePayload;
    if (!parsed?.subscription?.user_id || !Array.isArray(parsed.transactions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readSandboxStateFromCookie(
  cookieHeader: string | undefined,
  userId: string
): { subscription: SubscriptionRecord; transactions: PaymentTxRecord[] } | null {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(userId) ? userId : 'guest-local';
  const parsed = decodeSignedSandboxCookie(cookieHeader);
  if (!parsed || parsed.subscription.user_id !== safeId) return null;
  return {
    subscription: parsed.subscription,
    transactions: parsed.transactions.slice(0, 15),
  };
}

function buildSandboxStateCookie(payload: SignedSandboxCookiePayload): string {
  const trimmed: SignedSandboxCookiePayload = {
    subscription: payload.subscription,
    transactions: payload.transactions.slice(0, 15),
  };
  const encoded = Buffer.from(JSON.stringify(trimmed), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getCookieSecret()).update(encoded).digest('base64url');
  const secureFlag = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${SANDBOX_COOKIE_NAME}=${encodeURIComponent(`${encoded}.${sig}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secureFlag}`;
}

export interface CreatePaymentInput {
  authHeader?: string;
  cookieHeader?: string;
  planId?: string;
  sandboxUserId?: string;
  customerName?: string;
  customerEmail?: string;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
  setCookie?: string;
}

export async function handleCreatePayment(input: CreatePaymentInput): Promise<ApiResult> {
  const planId = input.planId as PlanCode | undefined;
  if (!planId || !(planId in PLAN_CATALOG)) {
    return {
      status: 400,
      body: { error: 'Paket langganan tidak valid. Pilih Paket Bulanan atau Musim Tanam.' },
    };
  }

  const plan = PLAN_CATALOG[planId];
  const admin = createAdminClient();

  let verifiedUserId: string | null = null;
  let userEmail = input.customerEmail || 'petani@tanihitung.id';
  let userName = input.customerName || 'Pengguna TaniHitung';

  const bearerToken = input.authHeader?.startsWith('Bearer ') ? input.authHeader.slice(7).trim() : '';

  if (admin) {
    if (!bearerToken) {
      return {
        status: 401,
        body: { error: 'Sesi login diperlukan untuk membuat tagihan pembayaran.' },
      };
    }
    const { data, error } = await admin.auth.getUser(bearerToken);
    if (error || !data.user) {
      return {
        status: 401,
        body: { error: 'Token sesi tidak valid atau telah kedaluwarsa.' },
      };
    }
    verifiedUserId = data.user.id;
    userEmail = data.user.email || userEmail;
    userName =
      (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
      userName;
  } else if (bearerToken && !bearerToken.startsWith('sandbox:') && bearerToken.split('.').length === 3) {
    const fbClaims = await verifyFirebaseIdToken(bearerToken);
    if (!fbClaims) {
      return {
        status: 401,
        body: { error: 'Token Firebase tidak valid atau telah kedaluwarsa.' },
      };
    }
    verifiedUserId = fbClaims.uid;
    userEmail = fbClaims.email || userEmail;
    userName = fbClaims.name || userName;
  } else {
    verifiedUserId = getSafeUserIdFromSandboxHeader(input.authHeader, input.sandboxUserId);
    if (!verifiedUserId) {
      return {
        status: 401,
        body: { error: 'Identitas sesi lokal tidak valid untuk simulasi pembayaran.' },
      };
    }
  }

  const shortId = crypto.randomBytes(3).toString('hex').toUpperCase();
  const orderId = `TH-PRO-${Date.now()}-${shortId}`;
  const nowIso = new Date().toISOString();

  let gatewayRef: string | null = `SBX-${shortId}`;
  let snapToken: string | null = null;
  let snapRedirectUrl: string | null = null;

  const midtransServerKey = process.env.MIDTRANS_SERVER_KEY || '';
  if (midtransServerKey) {
    const snapBase = isProductionMidtrans()
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const authEncoded = Buffer.from(`${midtransServerKey}:`).toString('base64');

    try {
      const midtransRes = await fetch(snapBase, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Basic ${authEncoded}`,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: orderId,
            gross_amount: plan.amount,
          },
          item_details: [
            {
              id: plan.code,
              price: plan.amount,
              quantity: 1,
              name: plan.name,
            },
          ],
          customer_details: {
            first_name: userName,
            email: userEmail,
          },
        }),
      });

      if (midtransRes.ok) {
        const snapData = (await midtransRes.json()) as { token?: string; redirect_url?: string };
        snapToken = snapData.token || null;
        snapRedirectUrl = snapData.redirect_url || null;
        gatewayRef = snapToken || gatewayRef;
      }
    } catch {
      // Fallback to structured sandbox payment instructions if gateway unreachable
    }
  }

  const txRecord: PaymentTxRecord = {
    id: crypto.randomUUID(),
    user_id: verifiedUserId,
    order_id: orderId,
    plan_purchased: plan.code,
    amount: plan.amount,
    status: 'pending',
    gateway_ref: gatewayRef,
    paid_at: null,
    created_at: nowIso,
  };

  let setCookie: string | undefined;

  if (admin) {
    const { error: insertErr } = await admin.from('payment_transactions').insert({
      user_id: txRecord.user_id,
      order_id: txRecord.order_id,
      plan_purchased: txRecord.plan_purchased,
      amount: txRecord.amount,
      status: txRecord.status,
      gateway_ref: txRecord.gateway_ref,
    });
    if (insertErr) {
      return {
        status: 500,
        body: { error: 'Gagal menyimpan tagihan pembayaran ke database.' },
      };
    }
  } else {
    sandboxTransactions.set(orderId, txRecord);
    if (!sandboxSubscriptions.has(verifiedUserId)) {
      const fromCookie = readSandboxStateFromCookie(input.cookieHeader, verifiedUserId);
      sandboxSubscriptions.set(
        verifiedUserId,
        fromCookie?.subscription ?? {
          user_id: verifiedUserId,
          plan_tier: 'free',
          valid_until: null,
          updated_at: nowIso,
        }
      );
    }
    const cookiePayload = readSandboxStateFromCookie(input.cookieHeader, verifiedUserId);
    const mergedTxs = [
      txRecord,
      ...(cookiePayload?.transactions ?? []).filter((t) => t.order_id !== txRecord.order_id),
    ];
    const currentSub = sandboxSubscriptions.get(verifiedUserId)!;
    setCookie = buildSandboxStateCookie({ subscription: currentSub, transactions: mergedTxs });
  }

  return {
    status: 200,
    setCookie,
    body: {
      order_id: orderId,
      plan_purchased: plan.code,
      plan_name: plan.name,
      amount: plan.amount,
      duration_days: plan.durationDays,
      status: 'pending',
      qris_reference: `QRIS-TANIHITUNG-${shortId}`,
      virtual_account: {
        bank: 'BRI / Mandiri VA',
        number: generateDeterministicVa(orderId),
      },
      snap_token: snapToken,
      snap_redirect_url: snapRedirectUrl,
      sandbox_available: !isProductionMidtrans(),
      created_at: nowIso,
    },
  };
}

export interface WebhookInput {
  authHeader?: string;
  cookieHeader?: string;
  body: Record<string, unknown>;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function handlePaymentWebhook(input: WebhookInput): Promise<ApiResult> {
  const payload = input.body || {};
  const orderId = typeof payload.order_id === 'string' ? payload.order_id.trim() : '';
  const isSandboxTrigger = payload.sandbox_trigger === true;

  if (!orderId) {
    return { status: 400, body: { error: 'order_id wajib disertakan.' } };
  }

  const admin = createAdminClient();

  // Retrieve existing transaction first
  let existingTx: PaymentTxRecord | null = null;
  if (admin) {
    const { data, error } = await admin
      .from('payment_transactions')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle();

    if (error) {
      return { status: 500, body: { error: 'Gagal memeriksa data transaksi.' } };
    }
    existingTx = (data as PaymentTxRecord | null) ?? null;
  } else {
    const cookiePayload = decodeSignedSandboxCookie(input.cookieHeader);
    const cookieTx = cookiePayload?.transactions.find((t) => t.order_id === orderId) ?? null;
    existingTx = sandboxTransactions.get(orderId) ?? cookieTx;
    if (existingTx && !sandboxTransactions.has(orderId)) {
      sandboxTransactions.set(orderId, existingTx);
    }
    if (cookiePayload?.subscription && !sandboxSubscriptions.has(cookiePayload.subscription.user_id)) {
      sandboxSubscriptions.set(cookiePayload.subscription.user_id, cookiePayload.subscription);
    }
  }

  if (!existingTx) {
    return { status: 404, body: { error: 'Transaksi tidak ditemukan.' } };
  }

  let nextStatus: 'paid' | 'failed' | 'expired' | 'pending' = 'pending';
  let gatewayRef = existingTx.gateway_ref;

  if (isSandboxTrigger) {
    if (isProductionMidtrans()) {
      return {
        status: 403,
        body: { error: 'Simulasi sandbox dinonaktifkan pada mode produksi.' },
      };
    }

    // Verify caller owns this transaction
    const token = input.authHeader?.startsWith('Bearer ') ? input.authHeader.slice(7).trim() : '';
    if (admin) {
      if (!token) {
        return { status: 401, body: { error: 'Otorisasi diperlukan untuk simulasi sandbox.' } };
      }
      const { data: userData, error: userErr } = await admin.auth.getUser(token);
      if (userErr || !userData.user || userData.user.id !== existingTx.user_id) {
        return { status: 403, body: { error: 'Akses ditolak untuk transaksi ini.' } };
      }
    } else if (token && !token.startsWith('sandbox:') && token.split('.').length === 3) {
      const fbClaims = await verifyFirebaseIdToken(token);
      if (!fbClaims || fbClaims.uid !== existingTx.user_id) {
        return { status: 403, body: { error: 'Akses ditolak untuk transaksi Firebase ini.' } };
      }
    } else {
      const sandboxCaller = getSafeUserIdFromSandboxHeader(
        input.authHeader,
        typeof payload.sandbox_user_id === 'string' ? payload.sandbox_user_id : undefined
      );
      if (!sandboxCaller || sandboxCaller !== existingTx.user_id) {
        return { status: 403, body: { error: 'Akses ditolak untuk transaksi sandbox ini.' } };
      }
    }

    nextStatus = 'paid';
    gatewayRef = `SANDBOX-WEBHOOK-OK-${Date.now()}`;
  } else {
    // Official Midtrans Webhook Validation
    const midtransServerKey = process.env.MIDTRANS_SERVER_KEY || '';
    const statusCode = typeof payload.status_code === 'string' ? payload.status_code : '';
    const grossAmount = typeof payload.gross_amount === 'string' ? payload.gross_amount : '';
    const signatureKey = typeof payload.signature_key === 'string' ? payload.signature_key : '';
    const transactionStatus =
      typeof payload.transaction_status === 'string' ? payload.transaction_status : '';
    const fraudStatus = typeof payload.fraud_status === 'string' ? payload.fraud_status : 'accept';

    if (!midtransServerKey || !statusCode || !grossAmount || !signatureKey) {
      return { status: 400, body: { error: 'Payload webhook Midtrans tidak lengkap.' } };
    }

    const expectedSignature = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${midtransServerKey}`)
      .digest('hex');

    if (!timingSafeHexEqual(expectedSignature, signatureKey)) {
      return { status: 403, body: { error: 'Signature key webhook tidak valid.' } };
    }

    if (Math.round(Number(grossAmount)) !== Math.round(Number(existingTx.amount))) {
      return { status: 400, body: { error: 'Nominal gross_amount tidak sesuai dengan tagihan.' } };
    }

    if (transactionStatus === 'settlement') {
      nextStatus = 'paid';
    } else if (transactionStatus === 'capture') {
      nextStatus = fraudStatus === 'challenge' ? 'pending' : 'paid';
    } else if (transactionStatus === 'expire') {
      nextStatus = 'expired';
    } else if (transactionStatus === 'deny' || transactionStatus === 'cancel') {
      nextStatus = 'failed';
    } else {
      nextStatus = 'pending';
    }

    if (typeof payload.transaction_id === 'string') {
      gatewayRef = payload.transaction_id;
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const planCode = (existingTx.plan_purchased as PlanCode) in PLAN_CATALOG
    ? (existingTx.plan_purchased as PlanCode)
    : 'monthly';
  const durationDays = PLAN_CATALOG[planCode].durationDays;

  let updatedSub: SubscriptionRecord | null = null;

  if (admin) {
    const { error: txUpdateErr } = await admin
      .from('payment_transactions')
      .update({
        status: nextStatus,
        gateway_ref: gatewayRef,
        paid_at: nextStatus === 'paid' ? nowIso : existingTx.paid_at,
      })
      .eq('order_id', orderId);

    if (txUpdateErr) {
      return { status: 500, body: { error: 'Gagal memperbarui status pembayaran.' } };
    }

    if (nextStatus === 'paid') {
      const { data: currentSub } = await admin
        .from('subscriptions')
        .select('valid_until')
        .eq('user_id', existingTx.user_id)
        .maybeSingle();

      const baseDate =
        currentSub?.valid_until && new Date(currentSub.valid_until).getTime() > now.getTime()
          ? new Date(currentSub.valid_until)
          : now;
      const validUntil = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();

      const { error: subErr } = await admin.from('subscriptions').upsert({
        user_id: existingTx.user_id,
        plan_tier: 'pro',
        valid_until: validUntil,
        updated_at: nowIso,
      });

      if (subErr) {
        return { status: 500, body: { error: 'Gagal mengaktifkan langganan Pro.' } };
      }

      updatedSub = {
        user_id: existingTx.user_id,
        plan_tier: 'pro',
        valid_until: validUntil,
        updated_at: nowIso,
      };
    }
  } else {
    const updatedTx: PaymentTxRecord = {
      ...existingTx,
      status: nextStatus,
      gateway_ref: gatewayRef,
      paid_at: nextStatus === 'paid' ? nowIso : existingTx.paid_at,
    };
    sandboxTransactions.set(orderId, updatedTx);

    if (nextStatus === 'paid') {
      const currentSub = sandboxSubscriptions.get(existingTx.user_id);
      const baseDate =
        currentSub?.valid_until && new Date(currentSub.valid_until).getTime() > now.getTime()
          ? new Date(currentSub.valid_until)
          : now;
      const validUntil = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();

      updatedSub = {
        user_id: existingTx.user_id,
        plan_tier: 'pro',
        valid_until: validUntil,
        updated_at: nowIso,
      };
      sandboxSubscriptions.set(existingTx.user_id, updatedSub);
    }
  }

  let setCookie: string | undefined;
  if (!admin) {
    const cookiePayload = readSandboxStateFromCookie(input.cookieHeader, existingTx.user_id);
    const existingSub =
      updatedSub ??
      sandboxSubscriptions.get(existingTx.user_id) ??
      cookiePayload?.subscription ?? {
        user_id: existingTx.user_id,
        plan_tier: 'free' as const,
        valid_until: null,
        updated_at: nowIso,
      };
    const latestTx = sandboxTransactions.get(orderId) ?? existingTx;
    const mergedTxs = [
      latestTx,
      ...(cookiePayload?.transactions ?? []).filter((t) => t.order_id !== orderId),
    ];
    setCookie = buildSandboxStateCookie({ subscription: existingSub, transactions: mergedTxs });
  }

  return {
    status: 200,
    setCookie,
    body: {
      ok: true,
      order_id: orderId,
      status: nextStatus,
      subscription: updatedSub,
    },
  };
}

export function getSandboxAccountState(userId: string): {
  subscription: SubscriptionRecord;
  transactions: PaymentTxRecord[];
} {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(userId) ? userId : 'guest-local';
  const subscription = sandboxSubscriptions.get(safeId) ?? {
    user_id: safeId,
    plan_tier: 'free',
    valid_until: null,
    updated_at: new Date().toISOString(),
  };

  const transactions = Array.from(sandboxTransactions.values())
    .filter((tx) => tx.user_id === safeId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return { subscription, transactions };
}
