import crypto from 'node:crypto';
import { verifySessionFromHeaders } from './_authCore.ts';
import { DbNotConfiguredError, getPostgresClient, type SqlClient } from './_db.ts';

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

// Server-side in-memory store used in dev when DATABASE_URL is absent and for Demo sandbox
const sandboxTransactions = new Map<string, PaymentTxRecord>();
const sandboxSubscriptions = new Map<string, SubscriptionRecord>();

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
  const isHttps = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  const securityFlags = isHttps ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  return `${SANDBOX_COOKIE_NAME}=${encodeURIComponent(`${encoded}.${sig}`)}; Path=/; HttpOnly; Max-Age=2592000${securityFlags}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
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
  const sessionUser = verifySessionFromHeaders(input.authHeader, input.cookieHeader);

  let sql: SqlClient | null = null;
  let dbError: DbNotConfiguredError | null = null;
  try {
    sql = await getPostgresClient();
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      dbError = err;
    } else {
      return { status: 500, body: { error: 'Gagal menghubungi database pembayaran.' } };
    }
  }

  let verifiedUserId: string | null = null;
  let userEmail = input.customerEmail || 'petani@tanihitung.id';
  let userName = input.customerName || 'Pengguna TaniHitung';
  let usePostgresStorage = false;

  if (sessionUser) {
    if (dbError) {
      return { status: 503, body: { error: dbError.message } };
    }
    verifiedUserId = sessionUser.id;
    userEmail = sessionUser.email || userEmail;
    userName = sessionUser.full_name || userName;
    usePostgresStorage = Boolean(sql);
  } else {
    const sandboxUserId = getSafeUserIdFromSandboxHeader(input.authHeader, input.sandboxUserId);
    const canUseSandbox = sandboxUserId === 'local-demo-petani' || !sql;
    if (!sandboxUserId || !canUseSandbox) {
      return {
        status: 401,
        body: { error: 'Sesi login diperlukan untuk membuat tagihan pembayaran.' },
      };
    }
    verifiedUserId = sandboxUserId;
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

  if (usePostgresStorage && sql) {
    try {
      await sql`
        INSERT INTO th_payment_transactions (
          id, user_id, order_id, plan_purchased, amount, status, gateway_ref
        )
        VALUES (
          ${txRecord.id}, ${txRecord.user_id}, ${txRecord.order_id},
          ${txRecord.plan_purchased}, ${txRecord.amount}, ${txRecord.status}, ${txRecord.gateway_ref}
        )
      `;
    } catch (err) {
      console.error('Insert payment transaction error:', err);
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

  let sql: SqlClient | null = null;
  try {
    sql = await getPostgresClient();
  } catch (err) {
    if (!(err instanceof DbNotConfiguredError)) {
      return { status: 500, body: { error: 'Gagal memeriksa data transaksi.' } };
    }
  }

  let existingTx: PaymentTxRecord | null = null;
  let storedInPostgres = false;

  if (sql) {
    try {
      const rows = await sql`
        SELECT id, user_id, order_id, plan_purchased, amount, status, gateway_ref, paid_at, created_at
        FROM th_payment_transactions
        WHERE order_id = ${orderId}
        LIMIT 1
      `;
      if (rows.length > 0) {
        const r = rows[0] as Record<string, unknown>;
        existingTx = {
          id: String(r.id),
          user_id: String(r.user_id),
          order_id: String(r.order_id),
          plan_purchased: String(r.plan_purchased),
          amount: Number(r.amount),
          status: r.status as PaymentTxRecord['status'],
          gateway_ref: r.gateway_ref ? String(r.gateway_ref) : null,
          paid_at: r.paid_at ? toIsoString(r.paid_at) : null,
          created_at: toIsoString(r.created_at),
        };
        storedInPostgres = true;
      }
    } catch (err) {
      console.error('Fetch payment transaction error:', err);
      return { status: 500, body: { error: 'Gagal memeriksa data transaksi.' } };
    }
  }

  if (!existingTx) {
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

    const sessionUser = verifySessionFromHeaders(input.authHeader, input.cookieHeader);
    if (storedInPostgres) {
      if (!sessionUser || sessionUser.id !== existingTx.user_id) {
        return { status: 403, body: { error: 'Akses ditolak untuk transaksi ini.' } };
      }
    } else {
      const sandboxCaller = getSafeUserIdFromSandboxHeader(
        input.authHeader,
        typeof payload.sandbox_user_id === 'string' ? payload.sandbox_user_id : undefined
      );
      const isOwner =
        (sessionUser && sessionUser.id === existingTx.user_id) ||
        (sandboxCaller && sandboxCaller === existingTx.user_id);
      if (!isOwner) {
        return { status: 403, body: { error: 'Akses ditolak untuk transaksi sandbox ini.' } };
      }
    }

    nextStatus = 'paid';
    gatewayRef = `SANDBOX-WEBHOOK-OK-${Date.now()}`;
  } else {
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
  const planCode =
    (existingTx.plan_purchased as PlanCode) in PLAN_CATALOG
      ? (existingTx.plan_purchased as PlanCode)
      : 'monthly';
  const durationDays = PLAN_CATALOG[planCode].durationDays;

  let updatedSub: SubscriptionRecord | null = null;
  let setCookie: string | undefined;

  if (storedInPostgres && sql) {
    try {
      const paidAt = nextStatus === 'paid' ? nowIso : existingTx.paid_at;
      await sql`
        UPDATE th_payment_transactions
        SET status = ${nextStatus},
            gateway_ref = ${gatewayRef},
            paid_at = ${paidAt}
        WHERE order_id = ${orderId}
      `;

      if (nextStatus === 'paid') {
        const subRows = await sql`
          SELECT valid_until FROM th_subscriptions WHERE user_id = ${existingTx.user_id} LIMIT 1
        `;
        const currentValid =
          subRows.length > 0 && (subRows[0] as Record<string, unknown>).valid_until
            ? new Date(String((subRows[0] as Record<string, unknown>).valid_until))
            : null;
        const baseDate =
          currentValid && currentValid.getTime() > now.getTime() ? currentValid : now;
        const validUntil = new Date(
          baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000
        ).toISOString();

        await sql`
          INSERT INTO th_subscriptions (user_id, plan_tier, valid_until, updated_at)
          VALUES (${existingTx.user_id}, 'pro', ${validUntil}, NOW())
          ON CONFLICT (user_id) DO UPDATE
          SET plan_tier = 'pro',
              valid_until = EXCLUDED.valid_until,
              updated_at = NOW()
        `;

        updatedSub = {
          user_id: existingTx.user_id,
          plan_tier: 'pro',
          valid_until: validUntil,
          updated_at: nowIso,
        };
      }
    } catch (err) {
      console.error('Update payment/subscription error:', err);
      return { status: 500, body: { error: 'Gagal memperbarui status pembayaran.' } };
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
      const validUntil = new Date(
        baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000
      ).toISOString();

      updatedSub = {
        user_id: existingTx.user_id,
        plan_tier: 'pro',
        valid_until: validUntil,
        updated_at: nowIso,
      };
      sandboxSubscriptions.set(existingTx.user_id, updatedSub);
    }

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
    const mergedTxs = [
      updatedTx,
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

export async function getAccountStateForRequest(input: {
  authHeader?: string;
  cookieHeader?: string;
  requestedUserId?: string;
}): Promise<{ subscription: SubscriptionRecord; transactions: PaymentTxRecord[] }> {
  const sessionUser = verifySessionFromHeaders(input.authHeader, input.cookieHeader);

  if (sessionUser) {
    let sql: SqlClient | null = null;
    try {
      sql = await getPostgresClient();
    } catch {
      sql = null;
    }

    if (sql) {
      try {
        const subRows = await sql`
          SELECT user_id, plan_tier, valid_until, updated_at
          FROM th_subscriptions
          WHERE user_id = ${sessionUser.id}
          LIMIT 1
        `;
        const txRows = await sql`
          SELECT id, user_id, order_id, plan_purchased, amount, status, gateway_ref, paid_at, created_at
          FROM th_payment_transactions
          WHERE user_id = ${sessionUser.id}
          ORDER BY created_at DESC
          LIMIT 25
        `;

        const subRow = subRows[0] as Record<string, unknown> | undefined;
        const subscription: SubscriptionRecord = subRow
          ? {
              user_id: sessionUser.id,
              plan_tier: (subRow.plan_tier as SubscriptionRecord['plan_tier']) || 'free',
              valid_until: subRow.valid_until ? toIsoString(subRow.valid_until) : null,
              updated_at: toIsoString(subRow.updated_at),
            }
          : {
              user_id: sessionUser.id,
              plan_tier: 'free',
              valid_until: null,
              updated_at: new Date().toISOString(),
            };

        const transactions: PaymentTxRecord[] = (txRows as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id),
          order_id: String(r.order_id),
          plan_purchased: String(r.plan_purchased),
          amount: Number(r.amount),
          status: r.status as PaymentTxRecord['status'],
          gateway_ref: r.gateway_ref ? String(r.gateway_ref) : null,
          paid_at: r.paid_at ? toIsoString(r.paid_at) : null,
          created_at: toIsoString(r.created_at),
        }));

        return { subscription, transactions };
      } catch (err) {
        console.error('Query account state error:', err);
      }
    }

    const cookieState = readSandboxStateFromCookie(input.cookieHeader, sessionUser.id);
    return cookieState ?? getSandboxAccountState(sessionUser.id);
  }

  const safeSandboxId =
    input.requestedUserId === 'local-demo-petani' ? 'local-demo-petani' : 'guest-local';
  const cookieState = readSandboxStateFromCookie(input.cookieHeader, safeSandboxId);
  return cookieState ?? getSandboxAccountState(safeSandboxId);
}
