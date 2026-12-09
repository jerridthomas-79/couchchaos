import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import os from 'node:os';

/** First LAN IPv4 address, so the dev QR code works even when the TV page is opened as localhost. */
function lanAddress(): string {
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return '';
}

// base './' makes the build work at any path: GitHub Pages (/couchchaos/), LAN dev, or a custom domain.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [preact()],
  define: { __LAN_HOST__: JSON.stringify(command === 'serve' ? lanAddress() : '') },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { target: 'es2020', assetsInlineLimit: 0, assetsDir: 'build' },
}));
