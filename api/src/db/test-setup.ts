import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { TEST_WORKERS, testDatabaseUrl, testSchema } from './test-database.js';

/** Applies the real migrations before any test runs, so tests check the real rules. */
export default async function setup() {
  const migrate = (worker: number) => {
    const url = new URL(testDatabaseUrl());
    url.searchParams.set('schema', testSchema(worker));
    return promisify(exec)('npm run db:migrate', {
      env: { ...process.env, DATABASE_URL: url.href },
    });
  };
  // One at a time, because Prisma locks the whole database while it migrates.
  for (let worker = 1; worker <= TEST_WORKERS; worker++) await migrate(worker);
}
