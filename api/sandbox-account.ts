import { getSandboxAccountState, readSandboxStateFromCookie } from './_paymentCore.ts';

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
}

export default function handler(req: VercelReq, res: VercelRes): void {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUserId = req.query?.user_id;
  const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId || 'guest-local';
  const rawCookie = req.headers.cookie;
  const cookieHeader = Array.isArray(rawCookie) ? rawCookie[0] : rawCookie;

  const cookieState = readSandboxStateFromCookie(cookieHeader, userId);
  if (cookieState) {
    res.status(200).json(cookieState);
    return;
  }

  const state = getSandboxAccountState(userId);
  res.status(200).json(state);
}
