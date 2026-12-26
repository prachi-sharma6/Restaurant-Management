import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { startSession } from '../auth/sessions.js';
import {
  forRestaurant,
  type RestaurantData,
  type RestaurantTables,
} from './restaurant-data.js';
import { seedSampleData } from './seed.js';
import { clearDatabase, createTestDatabase } from './test-database.js';

const db = createTestDatabase();

type Table = keyof RestaurantTables;
const tables: Table[] = [
  'user',
  'category',
  'menuItem',
  'dishPhoto',
  'diningTable',
  'bill',
  'order',
  'orderItem',
  'reservation',
  'reservationSlot',
  'roomType',
  'room',
  'stay',
  'stayNight',
  'billingSettings',
  'billCounter',
  'onlinePayment',
  'review',
];

/** The tables have different types but share these operations, which is all we need here. */
type Row = Record<string, unknown> & { id: string; restaurantId: string };
type Operations = Record<string, (args?: object) => Promise<unknown>>;
const operations = (data: object, table: Table) =>
  (data as Record<Table, Operations>)[table];

/** Everything restaurant B owns, read without limits, to compare before and after. */
const everythingInB = () =>
  Promise.all(
    tables.map((table) =>
      operations(db, table).findMany!({
        where: { restaurantId: idB },
        orderBy: { id: 'asc' },
      }),
    ),
  );

let idA: string;
let idB: string;
let dataA: RestaurantData;
const rowA = {} as Record<Table, Row>;
const rowB = {} as Record<Table, Row>;

beforeAll(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  const find = (slug: string) => db.restaurant.findUniqueOrThrow({ where: { slug } });
  idA = (await find('saffron-court')).id;
  idB = (await find('coastal-leaf')).id;
  dataA = forRestaurant(db, idA);
  for (const restaurantId of [idA, idB]) {
    const dishes = await db.menuItem.findMany({ where: { restaurantId }, take: 2 });
    await db.dishPhoto.createMany({
      data: dishes.map(({ id }) => ({
        restaurantId,
        menuItemId: id,
        webp: new Uint8Array([1]),
      })),
    });
  }
  // Two tables with a bill and an order each, in both restaurants.
  const diningTables = await db.diningTable.findMany({ orderBy: { label: 'asc' } });
  for (const { id: tableId, restaurantId, label } of [idA, idB].flatMap((id) =>
    diningTables.filter((table) => table.restaurantId === id).slice(0, 2),
  )) {
    const bill = await db.bill.create({
      data: { restaurantId, tableId, openTableId: tableId, tableLabel: label },
    });
    await db.onlinePayment.create({
      data: {
        id: crypto.randomUUID(),
        restaurantId,
        billId: bill.id,
        linkId: crypto.randomUUID(),
        url: 'https://pay.example.com',
        amountPaise: 100,
        expiresAt: new Date('2030-01-01'),
      },
    });
    await db.review.create({ data: { restaurantId, billId: bill.id, rating: 5 } });
    const order = await db.order.create({
      data: {
        restaurantId,
        billId: bill.id,
        number: 1,
        clientKey: crypto.randomUUID(),
      },
    });
    await db.orderItem.create({
      data: {
        restaurantId,
        orderId: order.id,
        name: 'Tea',
        diet: 'VEG',
        pricePaise: 100,
        quantity: 1,
      },
    });
    const startsAt = new Date('2030-01-01T12:00:00Z');
    const reservation = await db.reservation.create({
      data: {
        restaurantId,
        tableId,
        tableLabel: label,
        clientKey: crypto.randomUUID(),
        guestName: 'Guest',
        phone: '98765 43210',
        people: 2,
        startsAt,
        endsAt: new Date('2030-01-01T13:30:00Z'),
      },
    });
    await db.reservationSlot.create({
      data: { restaurantId, tableId, reservationId: reservation.id, startsAt },
    });
  }
  for (const restaurantId of [idA, idB]) {
    const rooms = await db.room.findMany({ where: { restaurantId }, take: 2 });
    for (const { id: roomId, label: roomLabel } of rooms) {
      const checkIn = new Date('2030-01-01');
      const { id: stayId } = await db.stay.create({
        data: {
          restaurantId,
          roomId,
          roomLabel,
          roomTypeName: 'Room',
          clientKey: crypto.randomUUID(),
          guestName: 'Guest',
          phone: '98765 43210',
          guests: 1,
          checkIn,
          checkOut: new Date('2030-01-02'),
          totalPaise: 100,
        },
      });
      await db.stayNight.create({
        data: { restaurantId, stayId, roomId, night: checkIn },
      });
    }
  }
  await db.billCounter.createMany({
    data: [idA, idB].flatMap((restaurantId) =>
      [2025, 2026].map((financialYear) => ({ restaurantId, financialYear })),
    ),
  });
  for (const table of tables) {
    const first = (restaurantId: string) =>
      operations(db, table).findFirstOrThrow!({
        where: { restaurantId },
      }) as Promise<Row>;
    rowA[table] = await first(idA);
    rowB[table] = await first(idB);
  }
});

afterAll(() => db.$disconnect());

describe.each(tables)("Restaurant A using B's real %s id", (table) => {
  const a = () => operations(dataA, table);
  const target = () => ({ id: rowB[table].id });
  const change = () => ({ updatedAt: new Date(0) });

  it('cannot read it', async () => {
    const where = target();
    expect(await a().findUnique!({ where })).toBeNull();
    expect(await a().findFirst!({ where })).toBeNull();
    expect(await a().findMany!({ where })).toEqual([]);
    expect(await a().count!({ where })).toBe(0);
    expect(await a().aggregate!({ where, _count: true })).toEqual({ _count: 0 });
    expect(await a().groupBy!({ by: ['id'], where })).toEqual([]);
    await expect(a().findUniqueOrThrow!({ where })).rejects.toMatchObject({
      code: 'P2025',
    });
    await expect(a().findFirstOrThrow!({ where })).rejects.toMatchObject({
      code: 'P2025',
    });
  });

  it('cannot read it by asking for restaurant B or widening the filter', async () => {
    expect(await a().findMany!({ where: { restaurantId: idB } })).toEqual([]);
    expect(await a().findMany!({ where: { AND: [{ restaurantId: idB }] } })).toEqual([]);

    const widened = { OR: [{ restaurantId: idA }, { restaurantId: idB }] };
    const everything = { NOT: { id: rowA[table].id } };
    for (const args of [{ where: widened }, { where: everything }, {}, undefined]) {
      const rows = (await a().findMany!(args)) as Row[];
      // A restaurant has one row of settings, so nothing is left when that one is excluded.
      const isLeftOut = table === 'billingSettings' && args?.where === everything;
      expect(rows.length > 0).toBe(!isLeftOut);
      if (isLeftOut) continue;
      expect(new Set(rows.map((row) => row.restaurantId))).toEqual(new Set([idA]));
    }
  });

  it('cannot change or delete it', async () => {
    const before = await everythingInB();
    const where = target();
    const data = change();

    await expect(a().update!({ where, data })).rejects.toMatchObject({ code: 'P2025' });
    await expect(a().delete!({ where })).rejects.toMatchObject({ code: 'P2025' });
    expect(await a().updateMany!({ where, data })).toEqual({ count: 0 });
    expect(await a().updateManyAndReturn!({ where, data })).toEqual([]);
    expect(await a().deleteMany!({ where })).toEqual({ count: 0 });
    // "Create it if it is missing" must not take over the row that exists in B.
    await expect(
      a().upsert!({ where, update: data, create: { ...rowB[table], restaurantId: idA } }),
    ).rejects.toMatchObject({ code: 'P2002' });

    expect(await everythingInB()).toEqual(before);
  });

  it('cannot add rows to restaurant B or move rows between restaurants', async () => {
    const before = await everythingInB();
    const copy = { ...rowB[table], id: undefined };
    const where = { id: rowA[table].id };
    const move = { restaurantId: idB };

    for (const attempt of [
      () => a().create!({ data: copy }),
      () => a().createMany!({ data: [rowA[table], copy] }),
      () => a().createManyAndReturn!({ data: [copy] }),
      () => a().upsert!({ where: target(), update: {}, create: rowB[table] }),
    ]) {
      await expect(attempt()).rejects.toThrow(/must use the current restaurantId/);
    }
    for (const attempt of [
      () => a().update!({ where, data: move }),
      () => a().updateMany!({ data: move }),
      () => a().updateManyAndReturn!({ data: move }),
      () => a().upsert!({ where, update: move, create: rowA[table] }),
    ]) {
      await expect(attempt()).rejects.toThrow(/cannot move to another restaurant/);
    }

    expect(await everythingInB()).toEqual(before);
  });

  it('can still read and change its own', async () => {
    const where = { id: rowA[table].id };
    expect(await a().findUnique!({ where })).toMatchObject(where);
    expect(await a().update!({ where, data: change() })).toMatchObject(where);
  });
});

describe('Restaurant data', () => {
  it("cannot reach B's rows through a relation", async () => {
    const before = await everythingInB();
    const where = { id: rowA.category.id };
    const menuItems = { connect: { id: rowB.menuItem.id } };
    await expect(dataA.category.update({ where, data: { menuItems } })).rejects.toThrow(
      /menuItems cannot be written/,
    );
    await expect(
      dataA.diningTable.update({
        where: { id: rowA.diningTable.id },
        data: { restaurant: { connect: { id: idB } } },
      }),
    ).rejects.toThrow(/restaurant cannot be written/);
    await expect(
      dataA.menuItem.update({
        where: { id: rowA.menuItem.id },
        data: { categoryId: rowB.category.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await everythingInB()).toEqual(before);
  });

  it('changes only its own rows when no filter is given', async () => {
    const before = await everythingInB();
    const { count } = await dataA.menuItem.updateMany({ data: { isAvailable: false } });
    expect(count).toBe(47);
    expect(await everythingInB()).toEqual(before);
  });

  it('keeps the same limits inside a transaction, and undoes it when it fails', async () => {
    const before = await everythingInB();
    const where = { id: rowB.diningTable.id };
    await dataA.transaction(async (tx) => {
      expect(await tx.diningTable.findUnique({ where })).toBeNull();
      expect(await tx.diningTable.updateMany({ data: { seats: 3 } })).toEqual({
        count: 4,
      });
    });
    await expect(
      dataA.transaction(async (tx) => {
        await tx.diningTable.updateMany({ data: { seats: 9 } });
        await tx.diningTable.delete({ where });
      }),
    ).rejects.toMatchObject({ code: 'P2025' });
    expect(await dataA.diningTable.count({ where: { seats: 3 } })).toBe(4);
    expect(await everythingInB()).toEqual(before);
  });

  it('refuses to work without a restaurant', () => {
    expect(() => forRestaurant(db, '')).toThrow(/needs a restaurant/);
    expect(() => forRestaurant(db, undefined as unknown as string)).toThrow();
  });

  it('does not offer raw SQL or tables that belong to no restaurant', () => {
    expect(Object.keys(dataA).sort()).toEqual(
      [...tables, 'restaurantId', 'transaction'].sort(),
    );
  });
});

describe('Restaurant pages in the API', () => {
  const pages = {
    admin: 'RESTAURANT_ADMIN',
    waiter: 'WAITER',
    kitchen: 'KITCHEN',
  } as const;

  it.each(Object.entries(pages))("%s never sends B's data to A", async (page, role) => {
    const app = createApp({ db, secureCookies: false });
    const open = async (restaurantId: string) => {
      const { id } = await db.user.findFirstOrThrow({ where: { restaurantId, role } });
      const token = await startSession(db, id);
      // Asking for restaurant B in every way a browser could must make no difference.
      return request(app)
        .get(`/api/workspaces/${page}?restaurantId=${idB}&restaurant=coastal-leaf`)
        .set('Cookie', `dineflow_session=${token}`)
        .set('X-Restaurant-Id', idB)
        .send({ restaurantId: idB });
    };

    const idsInB = (await everythingInB()).flatMap((rows) =>
      (rows as Row[]).map((row) => row.id),
    );
    const leaked = (text: string) => idsInB.filter((id) => text.includes(id));

    const answerA = await open(idA);
    expect(answerA.status).toBe(200);
    expect(leaked(answerA.text)).toEqual([]);

    // The same check does find B's ids in B's own answer, so it is able to notice a leak.
    const answerB = await open(idB);
    expect(leaked(answerB.text).length).toBeGreaterThan(0);
  });
});
