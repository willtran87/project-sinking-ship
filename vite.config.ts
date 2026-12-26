import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works from any path (GitHub Pages serves it from /project-sinking-ship/).
  base: './',
  server: {
    port: 5173,
    // Bind loopback by default to avoid exposing the dev server on LAN interfaces.
    // Opt in to LAN binding with VITE_DEV_HOST=true (or `vite --host`).
    host: process.env.VITE_DEV_HOST === 'true' ? true : (process.env.VITE_DEV_HOST || '127.0.0.1'),
  },
  build: {
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Monte Carlo balance simulations in tests/balance.test.ts run synchronously for ~5-10s each.
    testTimeout: 30_000,
  },
});
