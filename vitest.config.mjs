import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.mjs'],
    // The CLI e2e tests spawn node and render the full report, including surya graphs.
    testTimeout: 30000,
    coverage: {
      provider: 'istanbul',
      reporter: ['text', 'html'],
      include: ['src/**/*.js'],
    },
  },
});
