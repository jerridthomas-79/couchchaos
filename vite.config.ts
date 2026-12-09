import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' makes the build work at any path: GitHub Pages (/couchchaos/), LAN dev, or a custom domain.
export default defineConfig({
  base: './',
  plugins: [preact()],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { target: 'es2020', assetsInlineLimit: 0, assetsDir: 'build' },
});
