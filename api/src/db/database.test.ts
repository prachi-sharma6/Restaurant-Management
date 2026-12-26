import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Restaurant } from '../generated/prisma/client.js';
import { createDatabase, isDatabaseReady } from './client.js';
import { seedSampleData } from './seed.js';
import { clearDatabase, createTestDatabase } from './test-database.js';

const db = createTestDatabase();

const clear = () => clearDatabase(db);

afterAll(() => db.$disconnect());

describe('Database connection', () => {
  it('reports a working database as ready', async () => {
    expect(await isDatabaseReady(db)).toBe(true);
  });

  it('reports an unreachable database as not ready', async () => {
    const unreachable = createDatabase('postgresql://nobody:x@127.0.0.1:1/none');
    expect(await isDatabaseReady(unreachable)).toBe(false);
    await unreachable.$disconnect();
  });
});

describe('Database rules', () => {
  let first: Restaurant;
  let second: Restaurant;

  beforeEach(async () => {
    await clear();
    first = await db.restaurant.create({ data: { name: 'First', slug: 'first' } });
    second = await db.restaurant.create({ data: { name: 'Second', slug: 'second' } });
  });

  const addCategory = (restaurant: Restaurant, name = 'Mains') =>
    db.category.create({ data: { restaurantId: restaurant.id, name } });

  const addDish = (restaurant: Restaurant, categoryId: string, pricePaise = 10_000) =>
    db.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId,
        name: 'Dal',
        diet: 'VEG',
        pricePaise,
      },
    });

  const addTable = (restaurant: Restaurant, label: string, seats = 4) =>
    db.diningTable.create({ data: { restaurantId: restaurant.id, label, seats } });

  it('rejects a negative price', async () => {
    const category = await addCategory(first);
    await expect(addDish(first, category.id, -1)).rejects.toThrow(
      /menu_items_price_not_negative/,
    );
    await expect(addDish(first, category.id, 0)).resolves.toBeDefined();
  });

  it("rejects a dish in another restaurant's category", async () => {
    const category = await addCategory(second);
    await expect(addDish(first, category.id)).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a repeated table label in one restaurant but allows it in another', async () => {
    await addTable(first, 'T1');
    await expect(addTable(first, 'T1')).rejects.toMatchObject({ code: 'P2002' });
    await expect(addTable(second, 'T1')).resolves.toBeDefined();
  });

  it('rejects a table without seats', async () => {
    await expect(addTable(first, 'T1', 0)).rejects.toThrow(/dining_tables_seats_range/);
  });

  it('rejects blank names', async () => {
    await expect(addCategory(first, '   ')).rejects.toThrow(/categories_name_not_blank/);
  });

  it('requires a restaurant for staff and none for a super admin', async () => {
    const person = { name: 'Asha', email: 'asha@example.com' };
    await expect(db.user.create({ data: { ...person, role: 'WAITER' } })).rejects.toThrow(
      /users_restaurant_matches_role/,
    );
    await expect(
      db.user.create({
        data: { ...person, role: 'SUPER_ADMIN', restaurantId: first.id },
      }),
    ).rejects.toThrow(/users_restaurant_matches_role/);
  });

  it('keeps emails lowercase and unique', async () => {
    const add = (email: string) =>
      db.user.create({
        data: { name: 'Asha', email, role: 'WAITER', restaurantId: first.id },
      });
    await add('asha@example.com');
    await expect(add('asha@example.com')).rejects.toMatchObject({ code: 'P2002' });
    await expect(add('Asha@example.com')).rejects.toThrow(/users_email_lowercase/);
  });

  it('refuses to delete a restaurant that still has data', async () => {
    await addTable(first, 'T1');
    await expect(db.restaurant.delete({ where: { id: first.id } })).rejects.toMatchObject(
      { code: 'P2003' },
    );
  });
});

describe('Sample data', () => {
  const countAll = () =>
    Promise.all([
      db.restaurant.count(),
      db.user.count(),
      db.category.count(),
      db.menuItem.count(),
      db.diningTable.count(),
    ]);

  beforeAll(async () => {
    await clear();
    await seedSampleData(db, { withDemoPasswords: true });
  });

  it('creates two restaurants with staff, menus and tables', async () => {
    expect(await countAll()).toEqual([2, 7, 12, 68, 7]);
    expect(await db.menuItem.count({ where: { diet: { not: 'VEG' } } })).toBe(0);
  });

  it('never gives accounts the public demo password in production', async () => {
    await clear();
    await seedSampleData(db, { withDemoPasswords: false });
    expect(await db.user.count({ where: { passwordHash: { not: null } } })).toBe(0);
  });

  it('keeps changes and adds no copies when it runs again', async () => {
    const dosa = { name: 'Masala Dosa' };
    await db.menuItem.updateMany({ where: dosa, data: { pricePaise: 15_500 } });
    const before = await countAll();

    await seedSampleData(db, { withDemoPasswords: true });

    expect(await countAll()).toEqual(before);
    expect((await db.menuItem.findFirstOrThrow({ where: dosa })).pricePaise).toBe(15_500);
  });
});
