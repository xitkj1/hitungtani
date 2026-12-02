import { getHeaderValue } from './_authCore.ts';
import { getAccountStateForRequest } from './_paymentCore.ts';

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUserId = req.query?.user_id;
  const requestedUserId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
  const authHeader = getHeaderValue(req.headers, 'authorization');
  const cookieHeader = getHeaderValue(req.headers, 'cookie');

  const state = await getAccountStateForRequest({
    authHeader,
    cookieHeader,
    requestedUserId,
  });

  res.status(200).json(state);
}
