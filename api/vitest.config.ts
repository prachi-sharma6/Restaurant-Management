import { defineConfig } from 'vitest/config';
import { TEST_WORKERS } from './src/db/test-database.js';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: './src/db/test-setup.ts',
    maxWorkers: TEST_WORKERS,
    // Password hashing is slow on purpose, and slower still on a busy computer.
    testTimeout: 20_000,
  },
});
