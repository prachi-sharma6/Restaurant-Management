import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/** Tests give each worker its own schema. Everything else uses the database's default. */
export function createDatabase(connectionString: string, schema?: string) {
  // Give up quickly when PostgreSQL is unreachable instead of leaving requests waiting.
  const adapter = new PrismaPg(
    {
      connectionString,
      connectionTimeoutMillis: 3_000,
      // Connection poolers, such as Neon's, refuse this option, so send it only when needed.
      ...(schema && { options: `-c search_path=${schema}` }),
    },
    { schema },
  );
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
