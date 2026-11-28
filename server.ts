import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { TapifyStore } from './apps/web/src/edge/store';
import { AdminAuthManager } from './apps/web/src/edge/auth';
import { createTapifyRouter } from './apps/web/src/edge/api';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
const host = '0.0.0.0';

async function startServer(): Promise<void> {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager(process.env);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Mount /q/:code redirect bridge + /api/* routes before static/Vite middleware
  app.use(createTapifyRouter(store, auth));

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
