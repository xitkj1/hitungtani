import { isCsrfProtectedMutationValid } from './_authCore.ts';
import { handleCreatePayment } from './_paymentCore.ts';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

interface VercelRes {
  status(code: number): VercelRes;
  setHeader(name: string, value: string): VercelRes;
  json(data: unknown): void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!isCsrfProtectedMutationValid(req.headers)) {
    res.status(403).json({ error: 'Permintaan tidak diizinkan.' });
    return;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const rawCookie = req.headers.cookie;
  const cookieHeader = Array.isArray(rawCookie) ? rawCookie[0] : rawCookie;
  const body = req.body ?? {};

  const result = await handleCreatePayment({
    authHeader,
    cookieHeader,
    planId: typeof body.plan_id === 'string' ? body.plan_id : undefined,
    sandboxUserId: typeof body.sandbox_user_id === 'string' ? body.sandbox_user_id : undefined,
    customerName: typeof body.customer_name === 'string' ? body.customer_name : undefined,
    customerEmail: typeof body.customer_email === 'string' ? body.customer_email : undefined,
  });

  if (result.setCookie) {
    res.setHeader('Set-Cookie', result.setCookie);
  }
  res.status(result.status).json(result.body);
}
