import { existsSync } from 'node:fs';
import { createDatabase, type Database } from './client.js';

/** Test files that run at the same time. Each has its own schema, so they never collide. */
export const TEST_WORKERS = 4;
export const testSchema = (worker: number | string) => `test_worker_${worker}`;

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

export const createTestDatabase = () =>
  createDatabase(testDatabaseUrl(), testSchema(process.env.VITEST_POOL_ID ?? 1));

export const clearDatabase = (db: Database) =>
  db.$executeRaw`TRUNCATE restaurants, users, sessions, categories, menu_items, dish_photos, dining_tables, bills, orders, order_items, reservations, reservation_slots, room_types, rooms, stays, stay_nights, billing_settings, bill_counters, online_payments, reviews`;
