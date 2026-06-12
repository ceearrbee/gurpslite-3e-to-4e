import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globalSetup: ['src/test/globalSetup.ts'],
    // PDF extraction in globalSetup can take a few seconds on a cold cache.
    testTimeout: 20000,
  },
});
