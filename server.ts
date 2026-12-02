import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authHandler from './api/auth.ts';
import createPaymentHandler from './api/create-payment.ts';
import cyclesHandler from './api/cycles.ts';
import expensesHandler from './api/expenses.ts';
import paymentWebhookHandler from './api/payment-webhook.ts';
import sandboxAccountHandler from './api/sandbox-account.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.all('/api/auth', async (req, res) => {
    try {
      await authHandler(
        {
          method: req.method,
          headers: req.headers,
          body: (req.body ?? {}) as Record<string, unknown>,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan pada layanan autentikasi.' });
    }
  });

  app.all('/api/cycles', async (req, res) => {
    try {
      await cyclesHandler(
        {
          method: req.method,
          query: req.query as Record<string, string | string[] | undefined>,
          headers: req.headers,
          body: (req.body ?? {}) as Record<string, unknown>,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses data lahan.' });
    }
  });

  app.all('/api/expenses', async (req, res) => {
    try {
      await expensesHandler(
        {
          method: req.method,
          query: req.query as Record<string, string | string[] | undefined>,
          headers: req.headers,
          body: (req.body ?? {}) as Record<string, unknown>,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses catatan pengeluaran.' });
    }
  });

  app.post('/api/create-payment', async (req, res) => {
    try {
      await createPaymentHandler(
        {
          method: req.method,
          headers: req.headers,
          body: (req.body ?? {}) as Record<string, unknown>,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses tagihan.' });
    }
  });

  app.post('/api/payment-webhook', async (req, res) => {
    try {
      await paymentWebhookHandler(
        {
          method: req.method,
          headers: req.headers,
          body: (req.body ?? {}) as Record<string, unknown>,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses webhook pembayaran.' });
    }
  });

  app.get('/api/sandbox-account', async (req, res) => {
    try {
      await sandboxAccountHandler(
        {
          method: req.method,
          query: req.query as Record<string, string | string[] | undefined>,
          headers: req.headers,
        },
        res as never
      );
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat status akun.' });
    }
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
