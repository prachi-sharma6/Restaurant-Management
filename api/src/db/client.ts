import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createDatabase(connectionString: string) {
  // Give up quickly when PostgreSQL is unreachable instead of leaving requests waiting.
  const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 3_000 });
  return new PrismaClient({ adapter });
}

export type Database = ReturnType<typeof createDatabase>;

export async function isDatabaseReady(db: Database) {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
