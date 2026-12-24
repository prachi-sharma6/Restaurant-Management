import type { Database } from '../db/client.js';
import { sampleEmails, sampleRestaurants } from '../db/sample-data.js';
import { addSampleData, demoPasswordHash } from '../db/seed.js';
import type { Live } from '../live/live.js';

const RESET_EVERY_MS = 60 * 60 * 1000;
const ATTEMPTS = 3;

/** Resets happen on the full hour, so every server and page agrees on the time. */
export const nextResetAt = (now = Date.now()) =>
  new Date((Math.floor(now / RESET_EVERY_MS) + 1) * RESET_EVERY_MS);

/**
 * Deletes everything visitors added and puts the sample data back, all or nothing. People stay
 * signed in and the sample tables keep their QR codes, so a reset does not end anyone's visit.
 *
 * Refuses to touch a database with any restaurant that is not a sample one.
 */
export async function resetDemoData(db: Database) {
  const passwordHash = await demoPasswordHash();
  const slugs = sampleRestaurants.map(({ slug }) => slug);

  await db.$transaction(
    async (tx) => {
      const other = await tx.restaurant.findFirst({ where: { slug: { notIn: slugs } } });
      if (other) {
        throw new Error(
          `Demo mode deletes data, and "${other.name}" is not a sample restaurant. ` +
            'Turn DEMO_MODE off or use another database.',
        );
      }

      await tx.$executeRaw`TRUNCATE categories, menu_items, dish_photos, bills, orders, order_items, reservations, reservation_slots`;
      await tx.user.deleteMany({ where: { email: { notIn: sampleEmails } } });
      for (const { slug, tables } of sampleRestaurants) {
        const restaurant = { slug };
        await tx.diningTable.deleteMany({
          where: { restaurant, label: { notIn: tables.map(({ label }) => label) } },
        });
        for (const { label, seats } of tables) {
          await tx.diningTable.updateMany({
            where: { restaurant, label },
            data: { seats },
          });
        }
      }
      await addSampleData(tx, passwordHash);
    },
    { timeout: 20_000 },
  );
}

/** Resets now, then on every full hour. Fails at once if the database holds real data. */
export async function startDemoResets(db: Database, live: Live) {
  await resetDemoData(db);

  const resetAndTell = async () => {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        await resetDemoData(db);
        break;
      } catch (error) {
        // An order at the same moment can get in the way, so try again before waiting an hour.
        console.error(`Demo reset failed (${attempt} of ${ATTEMPTS})`, error);
      }
    }
    const restaurants = await db.restaurant.findMany({ select: { id: true } });
    for (const { id } of restaurants) live.publish(id, { about: 'menu' });
  };
  const schedule = () => {
    const wait = nextResetAt().getTime() - Date.now();
    setTimeout(() => {
      schedule();
      resetAndTell().catch((error) => console.error('Demo reset failed', error));
    }, wait).unref();
  };
  schedule();
}
