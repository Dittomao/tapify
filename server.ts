import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { TapifyStore } from './apps/web/src/edge/store';
import { AdminAuthManager } from './apps/web/src/edge/auth';
import { createTapifyRouter } from './apps/web/src/edge/api';
import { APP_CSP, BASE_SECURITY_HEADERS, PROFILE_CSP } from './apps/web/src/edge/security';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
// Loopback by default. Set HOST=0.0.0.0 only for an intentional LAN test.
const host = process.env.HOST?.trim() || '127.0.0.1';

const PRIVATE_DEV_PATH =
  /^\/(?:\.dev\.vars(?:$|\/)|\.env(?:$|\.|\/)|\.wrangler(?:$|\/)|\.git(?:$|\/)|[^/]*\.pem$)/i;

async function startServer(): Promise<void> {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager(process.env);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(express.json({ limit: '512kb' }));
  app.use((req: Request, res: Response, next) => {
    res.set(BASE_SECURITY_HEADERS);
    // Vite's dev client uses a separate WebSocket origin; production has no
    // such socket and gets the strict policy.
    if (isProduction) {
      res.set('Content-Security-Policy', req.path.startsWith('/p/') ? PROFILE_CSP : APP_CSP);
    }
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  // Never expose local secret/config files through the Vite middleware.
  app.use((req: Request, res: Response, next) => {
    if (PRIVATE_DEV_PATH.test(req.path)) {
      res.status(404).type('text/plain').send('Not found');
      return;
    }
    next();
  });

  // Mount /q/:code redirect bridge + /api/* routes before static/Vite middleware
  app.use(createTapifyRouter(store, auth));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const status =
      typeof err === 'object' &&
      err !== null &&
      ((err as { type?: string }).type === 'entity.too.large' ||
        (err as { status?: number }).status === 413)
        ? 413
        : 400;
    res
      .status(status)
      .json({ error: status === 413 ? 'Request body too large.' : 'Invalid request.' });
  });

  if (isProduction) {
    const distDir = path.resolve(rootDir, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));

    app.use(async (_req: Request, res: Response) => {
      const status = typeof res.locals.spaStatusCode === 'number' ? res.locals.spaStatusCode : 200;
      const html = await fs.readFile(indexHtmlPath, 'utf-8');
      res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    });
  } else {
    const vite = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use(async (req: Request, res: Response) => {
      try {
        const status =
          typeof res.locals.spaStatusCode === 'number' ? res.locals.spaStatusCode : 200;
        const rawHtml = await fs.readFile(path.resolve(rootDir, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(transformed);
      } catch (err) {
        if (err instanceof Error) {
          vite.ssrFixStacktrace(err);
        }
        res.status(500).send('Internal server error');
      }
    });
  }

  app.listen(port, host, () => {
    console.log(`Tapify server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Tapify server:', err);
  process.exit(1);
});
