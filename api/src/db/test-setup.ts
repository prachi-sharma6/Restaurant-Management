import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database.js';

/** Applies the real migrations before any test runs, so tests check the real rules. */
export default function setup() {
  execSync('npm run db:migrate', {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'pipe',
  });
}
