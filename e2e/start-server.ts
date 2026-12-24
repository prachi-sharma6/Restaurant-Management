import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createApp } from '../api/src/app.js';
import { createDatabase } from '../api/src/db/client.js';
import { seedSampleData } from '../api/src/db/seed.js';
import { clearDatabase, testDatabaseUrl } from '../api/src/db/test-database.js';

/** Starts the whole app on fresh sample data, in its own schema of the test database. */
if (existsSync('api/.env')) process.loadEnvFile('api/.env');
const schema = 'e2e';
const url = new URL(testDatabaseUrl());
url.searchParams.set('schema', schema);
execSync('npm run db:migrate', {
  env: { ...process.env, DATABASE_URL: url.href },
  stdio: 'pipe',
});

const db = createDatabase(testDatabaseUrl(), schema);
await clearDatabase(db);
await seedSampleData(db, { withDemoPasswords: true });

// Extra tables for the load test, so it stays within the order limit of each table.
const loadTables = Number(process.env.LOAD_TABLES ?? 0);
if (loadTables > 0) {
  const { id: restaurantId } = await db.restaurant.findFirstOrThrow({
    where: { slug: 'coastal-leaf' },
  });
  await db.diningTable.createMany({
    data: Array.from({ length: loadTables }, (_, index) => ({
      restaurantId,
      label: `Load ${index + 1}`,
      seats: 4,
    })),
  });
}

const port = Number(process.env.E2E_PORT);
createApp({ db, secureCookies: true, webRoot: 'web/dist' }).listen(port, () => {
  console.log(`Test server ready at http://localhost:${port}`);
});
