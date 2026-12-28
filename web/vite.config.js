import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const smartFillTarget = process.env.PUFFIN_SMART_FILL_ORIGIN || 'http://127.0.0.1:8002';

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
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
  build: {
    target: 'es2022',
  },
});
