import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Server-side proxy target only (never exposed to browser JS — intentionally no VITE_ prefix).
const apiTarget = process.env.MINDLOOP_API_TARGET ?? 'http://127.0.0.1:3001';

const apiProxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true,
    secure: true,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
});
