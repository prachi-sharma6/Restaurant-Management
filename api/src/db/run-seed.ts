import { loadConfig } from '../config.js';
import { createDatabase } from './client.js';
import { seedSampleData } from './seed.js';

const { databaseUrl, demoPasswords } = loadConfig();
const db = createDatabase(databaseUrl);
try {
  await seedSampleData(db, { withDemoPasswords: demoPasswords });
  const [restaurants, dishes, tables, staff] = await Promise.all([
    db.restaurant.count(),
    db.menuItem.count(),
    db.diningTable.count(),
    db.user.count(),
  ]);
  console.log(
    `Sample data is ready. The database now has ${restaurants} restaurants, ` +
      `${dishes} dishes, ${tables} tables and ${staff} staff accounts.`,
  );
} finally {
  await db.$disconnect();
}
