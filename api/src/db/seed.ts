import type { Database } from './client.js';
import { sampleRestaurants, superAdmin } from './sample-data.js';

/**
 * Adds the sample restaurants. Safe to run again: it adds what is missing and never
 * changes or deletes anything that is already there.
 */
export async function seedSampleData(db: Database) {
  await db.$transaction(
    async (tx) => {
      await tx.user.upsert({
        where: { email: superAdmin.email },
        create: { ...superAdmin, role: 'SUPER_ADMIN' },
        update: {},
      });

      for (const { name, slug, staff, tables, menu } of sampleRestaurants) {
        const { id: restaurantId } = await tx.restaurant.upsert({
          where: { slug },
          create: { name, slug },
          update: {},
        });

        await tx.user.createMany({
          data: staff.map((person) => ({ ...person, restaurantId })),
          skipDuplicates: true,
        });
        await tx.diningTable.createMany({
          data: tables.map((table) => ({ ...table, restaurantId })),
          skipDuplicates: true,
        });

        for (const [sortOrder, { category, dishes }] of menu.entries()) {
          const { id: categoryId } = await tx.category.upsert({
            where: { restaurantId_name: { restaurantId, name: category } },
            create: { restaurantId, name: category, sortOrder },
            update: {},
          });
          await tx.menuItem.createMany({
            data: dishes.map(([name, rupees, diet, description]) => ({
              restaurantId,
              categoryId,
              name,
              description,
              diet,
              pricePaise: rupees * 100,
            })),
            skipDuplicates: true,
          });
        }
      }
    },
    { timeout: 20_000 },
  );
}
