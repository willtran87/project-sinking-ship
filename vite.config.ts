import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works from any path (GitHub Pages serves it from /project-sinking-ship/).
  base: './',
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
