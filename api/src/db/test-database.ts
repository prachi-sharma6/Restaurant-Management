import { existsSync } from 'node:fs';
import type { Database } from './client.js';

/** The database used by tests. Refuses any address that could hold real data. */
export function testDatabaseUrl() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is missing. Run: npm run db:setup');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database that ends in "_test".');
  }
  return url;
}

export const clearDatabase = (db: Database) =>
  db.$executeRaw`TRUNCATE restaurants, users, sessions, categories, menu_items, dish_photos, dining_tables`;
