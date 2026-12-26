import { hashPassword } from '../auth/password.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Database } from './client.js';
import {
  DEMO_PASSWORD,
  sampleEmails,
  sampleRestaurants,
  superAdmin,
} from './sample-data.js';

export const demoPasswordHash = () => hashPassword(DEMO_PASSWORD);

/** Adds whatever is missing from the sample data. Never changes or deletes what is there. */
export async function addSampleData(
  tx: Prisma.TransactionClient,
  passwordHash: string | null,
) {
  await tx.user.upsert({
    where: { email: superAdmin.email },
    create: { ...superAdmin, role: 'SUPER_ADMIN' },
    update: {},
  });

  for (const sample of sampleRestaurants) {
    const { name, slug, city, billing, staff, tables, menu, roomTypes } = sample;
    const { id: restaurantId } = await tx.restaurant.upsert({
      where: { slug },
      create: { name, slug, city },
      update: {},
    });
    // For sample restaurants from before places had a city.
    await tx.restaurant.updateMany({ where: { slug, city: '' }, data: { city } });

    await tx.billingSettings.createMany({
      data: [{ ...billing, restaurantId }],
      skipDuplicates: true,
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

    for (const { rooms, rupees, weekendRupees, ...type } of roomTypes) {
      const { id: roomTypeId } = await tx.roomType.upsert({
        where: { restaurantId_name: { restaurantId, name: type.name } },
        create: {
          ...type,
          restaurantId,
          pricePaise: rupees * 100,
          weekendPricePaise: weekendRupees ? weekendRupees * 100 : null,
        },
        update: {},
      });
      await tx.room.createMany({
        data: rooms.map((label) => ({ restaurantId, roomTypeId, label })),
        skipDuplicates: true,
      });
    }
  }

  if (passwordHash) {
    await tx.user.updateMany({
      where: { email: { in: sampleEmails }, passwordHash: null },
      data: { passwordHash },
    });
  }
}

/** Adds the sample restaurants. Safe to run again. */
export async function seedSampleData(
  db: Database,
  { withDemoPasswords }: { withDemoPasswords: boolean },
) {
  const passwordHash = withDemoPasswords ? await demoPasswordHash() : null;
  await db.$transaction((tx) => addSampleData(tx, passwordHash), { timeout: 20_000 });
}
