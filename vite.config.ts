import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'apps/web/src'),
      '@tapify/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@tapify/qr': path.resolve(rootDir, 'packages/qr/src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    allowedHosts: ['localhost', '127.0.0.1', '[::1]'],
    hmr: false,
    fs: {
      deny: ['.dev.vars', '.env', '.env.*', '.wrangler/**', '.git/**', '*.pem'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
