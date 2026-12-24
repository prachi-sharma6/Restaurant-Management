import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: './src/db/test-setup.ts',
    // Test files share one database, so they take turns.
    fileParallelism: false,
    // Password hashing is slow on purpose, and slower still on a busy computer.
    testTimeout: 20_000,
  },
});
