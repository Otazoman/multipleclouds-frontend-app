import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { versionJsonPlugins } from './plugins/version-json.ts';

// The API that `npm run dev` forwards /api to. Local default: the AWS API of the
// backend's compose.yaml (port 8081). Read here only.
const apiTarget = process.env.API_PROXY_TARGET || 'http://localhost:8081';

export default defineConfig({
  plugins: [react(), ...versionJsonPlugins()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // No rewrite: the API serves the /api prefix itself.
      '/api': { target: apiTarget },
    },
  },
  build: {
    // No data: URIs, no inline <script> or <style> (Content-Security-Policy).
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  test: {
    include: ['__tests__/**/*.test.{ts,tsx}'],
  },
});
