import {
  buildClearSessionCookie,
  buildSessionCookie,
  getHeaderValue,
  isCsrfProtectedMutationValid,
  isHttpsRequest,
  loginUserAccount,
  registerUserAccount,
  verifySessionFromHeaders,
} from './_authCore.ts';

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
  const authHeader = getHeaderValue(req.headers, 'authorization');
  const cookieHeader = getHeaderValue(req.headers, 'cookie');
  const isHttps = isHttpsRequest(req.headers);

  if (req.method === 'GET') {
    const user = verifySessionFromHeaders(authHeader, cookieHeader);
    res.status(200).json({ user });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!isCsrfProtectedMutationValid(req.headers)) {
    res.status(403).json({ error: 'Permintaan tidak valid.' });
    return;
  }

  const body = req.body ?? {};
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'logout') {
    res.setHeader('Set-Cookie', buildClearSessionCookie(isHttps));
    res.status(200).json({ ok: true });
    return;
  }

  const username = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const fullName = typeof body.full_name === 'string' ? body.full_name : undefined;

  if (action === 'register') {
    const result = await registerUserAccount({ username, password, fullName });
    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(result.token, isHttps));
    }
    res.status(result.status).json(
      result.user
        ? { user: result.user, token: result.token }
        : { error: result.error || 'Gagal mendaftar.' }
    );
    return;
  }

  if (action === 'login') {
    const result = await loginUserAccount({ username, password });
    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(result.token, isHttps));
    }
    res.status(result.status).json(
      result.user
        ? { user: result.user, token: result.token }
        : { error: result.error || 'Username atau password salah.' }
    );
    return;
  }

  res.status(400).json({ error: 'Aksi autentikasi tidak dikenali.' });
}
