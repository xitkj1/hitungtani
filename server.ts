import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGoogleAuthUrl, exchangeGoogleAuthCode, verifySignedState } from './api/_googleAuthCore.ts';
import {
  getSandboxAccountState,
  handleCreatePayment,
  handlePaymentWebhook,
  readSandboxStateFromCookie,
} from './api/_paymentCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function escapeHtmlJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/auth/google/url', (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${port}`;
    const reqOrigin = `${proto}://${host}`;
    const result = buildGoogleAuthUrl(reqOrigin);
    res.status(200).json(result);
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${port}`;
    const reqOrigin = `${proto}://${host}`;

    if (oauthError || !code || !verifySignedState(state)) {
      const payload = escapeHtmlJson({
        type: 'GOOGLE_OAUTH_ERROR',
        error: oauthError ? 'Login Google dibatalkan.' : 'Sesi verifikasi Google tidak valid.',
      });
      res.status(400).send(`<!doctype html><html><body><script>
        if (window.opener) {
          window.opener.postMessage(${payload}, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      </script><p>Autentikasi gagal. Anda dapat menutup jendela ini.</p></body></html>`);
      return;
    }

    const profile = await exchangeGoogleAuthCode(code, reqOrigin);
    if ('error' in profile) {
      const payload = escapeHtmlJson({
        type: 'GOOGLE_OAUTH_ERROR',
        error: profile.error,
      });
      res.status(400).send(`<!doctype html><html><body><script>
        if (window.opener) {
          window.opener.postMessage(${payload}, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      </script><p>Autentikasi gagal. Anda dapat menutup jendela ini.</p></body></html>`);
      return;
    }

    const payload = escapeHtmlJson({
      type: 'GOOGLE_OAUTH_SUCCESS',
      user: profile,
    });
    res.status(200).send(`<!doctype html><html><body><script>
      if (window.opener) {
        window.opener.postMessage(${payload}, window.location.origin);
        window.close();
      } else {
        window.location.href = '/';
      }
    </script><p>Login Google berhasil. Mengalihkan kembali ke TaniHitung...</p></body></html>`);
  });

  app.get(['/auth/supabase-callback', '/auth/supabase-callback/'], (_req, res) => {
    res.status(200).send(`<!doctype html><html><body><script>
      (function () {
        var hash = window.location.hash || '';
        var search = window.location.search || '';
        if (window.opener) {
          window.opener.postMessage({
            type: 'SUPABASE_OAUTH_CALLBACK',
            hash: hash,
            search: search
          }, window.location.origin);
          window.close();
        } else {
          window.location.href = '/' + search + hash;
        }
      })();
    </script><p>Memproses login Google...</p></body></html>`);
  });

  app.post('/api/create-payment', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await handleCreatePayment({
        authHeader: req.headers.authorization,
        cookieHeader: req.headers.cookie,
        planId: typeof body.plan_id === 'string' ? body.plan_id : undefined,
        sandboxUserId: typeof body.sandbox_user_id === 'string' ? body.sandbox_user_id : undefined,
        customerName: typeof body.customer_name === 'string' ? body.customer_name : undefined,
        customerEmail: typeof body.customer_email === 'string' ? body.customer_email : undefined,
      });
      if (result.setCookie) {
        res.setHeader('Set-Cookie', result.setCookie);
      }
      res.status(result.status).json(result.body);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses tagihan.' });
    }
  });

  app.post('/api/payment-webhook', async (req, res) => {
    try {
      const result = await handlePaymentWebhook({
        authHeader: req.headers.authorization,
        cookieHeader: req.headers.cookie,
        body: (req.body ?? {}) as Record<string, unknown>,
      });
      if (result.setCookie) {
        res.setHeader('Set-Cookie', result.setCookie);
      }
      res.status(result.status).json(result.body);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses webhook pembayaran.' });
    }
  });

  app.get('/api/sandbox-account', (req, res) => {
    const userId = typeof req.query.user_id === 'string' ? req.query.user_id : 'guest-local';
    const cookieState = readSandboxStateFromCookie(req.headers.cookie, userId);
    const state = cookieState ?? getSandboxAccountState(userId);
    res.status(200).json(state);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`TaniHitung server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
