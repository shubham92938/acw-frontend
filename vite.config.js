import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// The browser only ever calls relative /api URLs. In development Vite proxies them to the API;
// in production the host (e.g. Render rewrite rules) forwards /api/* to the backend service.
const API_TARGET = process.env.VITE_API_PROXY || 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@site': path.resolve(import.meta.dirname, 'src/site'),
      '@erp': path.resolve(import.meta.dirname, 'src/erp'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true, proxy: { '/api': { target: API_TARGET } } },
});
