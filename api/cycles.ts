import {
  getHeaderValue,
  isCsrfProtectedMutationValid,
  verifySessionFromHeaders,
} from './_authCore.ts';
import { deleteUserCycle, listUserCycles, saveUserCycle } from './_dataCore.ts';

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  const authHeader = getHeaderValue(req.headers, 'authorization');
  const cookieHeader = getHeaderValue(req.headers, 'cookie');
  const user = verifySessionFromHeaders(authHeader, cookieHeader);

  if (!user) {
    res.status(401).json({ error: 'Sesi login diperlukan.' });
    return;
  }

  if (req.method === 'GET') {
    const result = await listUserCycles(user.id);
    res
      .status(result.status)
      .json(result.cycles ? { cycles: result.cycles } : { error: result.error });
    return;
  }

  if (!isCsrfProtectedMutationValid(req.headers)) {
    res.status(403).json({ error: 'Permintaan tidak diizinkan.' });
    return;
  }

  if (req.method === 'POST') {
    const result = await saveUserCycle(user.id, req.body ?? {});
    res
      .status(result.status)
      .json(result.saved ? { saved: result.saved } : { error: result.error });
    return;
  }

  if (req.method === 'DELETE') {
    const rawId = req.query?.id;
    const cycleId = Array.isArray(rawId) ? rawId[0] : rawId || '';
    if (!cycleId) {
      res.status(400).json({ error: 'ID lahan wajib disertakan.' });
      return;
    }
    const result = await deleteUserCycle(user.id, cycleId);
    res.status(result.status).json(result.error ? { error: result.error } : { ok: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
