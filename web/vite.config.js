import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const smartFillTarget = process.env.PUFFIN_SMART_FILL_ORIGIN || 'http://127.0.0.1:8002';

// Mirrors the production security headers in vercel.json so dev/preview checks
// exercise the same policy. connect-src keeps Vite's HMR websocket working.
export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self'; connect-src 'self' https: ws: wss:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Frame-Options': 'DENY',
};

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    headers: SECURITY_HEADERS,
    proxy: {
      '/api/discover': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
      '/api/smart-fill': {
        target: smartFillTarget,
        changeOrigin: true,
      },
    },
  },
  preview: {
    headers: SECURITY_HEADERS,
  },
  build: {
    target: 'es2022',
  },
});
