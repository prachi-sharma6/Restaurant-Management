import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { sampleRestaurants } from '../db/sample-data.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import { createLive } from '../live/live.js';
import { nextResetAt, resetDemoData, startDemoResets } from './reset.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let visitor: Client;
let admin: Client;

/** What the sample data looks like, without ids and times that change. */
const contents = async () => ({
  dishes: await db.menuItem.findMany({
    orderBy: [{ restaurantId: 'asc' }, { name: 'asc' }],
    select: {
      name: true,
      pricePaise: true,
      isAvailable: true,
      category: { select: { name: true, sortOrder: true } },
    },
  }),
  tables: await db.diningTable.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, label: true, seats: true, qrToken: true },
  }),
  staff: await db.user.findMany({
    orderBy: { email: 'asc' },
    select: { id: true, name: true, email: true, isActive: true },
  }),
  orders: await db.order.count(),
  bills: await db.bill.findMany({
    orderBy: [{ restaurantId: 'asc' }, { closedAt: 'asc' }],
    select: { financialYear: true, number: true, closedAt: true, totalPaise: true },
  }),
  billing: await db.billingSettings.findMany({
    orderBy: { gstin: 'asc' },
    select: { gstin: true, gstPercent: true, businessName: true },
  }),
  reservations: await db.reservation.count(),
  stays: await db.stay.findMany({
    orderBy: { roomLabel: 'asc' },
    select: { roomLabel: true, guestName: true, checkIn: true, checkOut: true },
  }),
  rooms: await db.room.findMany({
    orderBy: { qrToken: 'asc' },
    select: { label: true, qrToken: true },
  }),
  nights: await db.stayNight.count(),
});
/** What visitors ordered. The sample sales of past days are paid. */
const visitorOrders = () => db.order.count({ where: { bill: { closedAt: null } } });
const signIn = (role: unknown) => visitor('post', '/demo/sign-in').send({ role });
const orderAt = async (table: string) => {
  const { id: dishId, pricePaise } = await db.menuItem.findFirstOrThrow({
    where: { restaurant: { slug: 'saffron-court' } },
  });
  const { qrToken } = await db.diningTable.findFirstOrThrow({
    where: { label: table, restaurant: { slug: 'saffron-court' } },
  });
  return visitor('post', `/guest/${qrToken}/orders`).send({
    clientKey: crypto.randomUUID(),
    totalPaise: pricePaise,
    items: [{ dishId, quantity: 1 }],
  });
};

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false, isDemo: true });
  visitor = clientFor(app, '/api');
  admin = clientFor(
    app,
    '/api',
    await sessionCookie(db, 'saffron-court', 'RESTAURANT_ADMIN'),
  );
});

afterAll(() => db.$disconnect());

describe('Outside the demo', () => {
  it('has no one-click sign-in', async () => {
    visitor = clientFor(createApp({ db, secureCookies: false }), '/api');
    expect((await visitor('get', '/demo')).body).toEqual({ demo: null });
    const res = await signIn('SUPER_ADMIN');
    expect(res.status).toBe(404);
    expect(res.get('Set-Cookie')).toBeUndefined();
    expect(await db.session.count()).toBe(1);
  });
});

describe('One-click sign-in', () => {
  it.each(['SUPER_ADMIN', 'RESTAURANT_ADMIN', 'WAITER', 'KITCHEN'])(
    'opens the page of a %s',
    async (role) => {
      const res = await signIn(role);
      expect(res.body.user).toMatchObject({ role });
      const cookie = res.get('Set-Cookie')![0]!;
      expect(cookie).toContain('HttpOnly');
      const session = await clientFor(
        app,
        '/api',
        cookie.split(';')[0],
      )('get', '/auth/session');
      expect(session.body.user.role).toBe(role);
    },
  );

  it('accepts only a role, never an account', async () => {
    const { id } = await db.user.findFirstOrThrow();
    for (const body of [
      {},
      { role: 'OWNER' },
      { role: 'WAITER', id },
      { email: 'a@b.co' },
    ]) {
      expect((await visitor('post', '/demo/sign-in').send(body)).status).toBe(400);
    }
  });

  it('tells visitors where to order and when the data is reset', async () => {
    await resetDemoData(db);
    const { demo } = (await visitor('get', '/demo')).body;
    expect(
      (await visitor('get', demo.guestPath.replace('/t/', '/guest/'))).body.table,
    ).toBe('T1');
    const entered = await visitor('post', `${demo.roomPath}/enter`).send({
      digits: demo.roomDigits,
    });
    expect(entered.status).toBe(200);
    expect(Date.parse(demo.nextResetAt)).toBeGreaterThan(Date.now());
    const time = (iso: string) => nextResetAt(Date.parse(iso)).toISOString();
    expect(time('2027-01-01T10:20:00Z')).toBe('2027-01-01T11:00:00.000Z');
    expect(time('2027-01-01T11:00:00Z')).toBe('2027-01-01T12:00:00.000Z');
  });
});

describe('Sharing the demo', () => {
  it('keeps the demo accounts as they are, but lets visitors add people', async () => {
    const waiter = await db.user.findFirstOrThrow({
      where: { email: 'waiter@saffron.example.com' },
    });
    const off = () => admin('patch', `/staff/${waiter.id}`).send({ isActive: false });
    expect((await off()).status).toBe(403);
    const password = { password: 'something else' };
    expect(
      (await admin('put', `/staff/${waiter.id}/password`).send(password)).status,
    ).toBe(403);
    expect(await db.user.findUnique({ where: { id: waiter.id } })).toEqual(waiter);

    const person = { name: 'New', email: 'new@example.com', role: 'WAITER', ...password };
    const { id } = (await admin('post', '/staff').send(person)).body;
    expect((await admin('patch', `/staff/${id}`).send({ isActive: false })).status).toBe(
      204,
    );
  });

  it('takes no photos from strangers', async () => {
    const { id } = await db.menuItem.findFirstOrThrow({
      where: { restaurant: { slug: 'saffron-court' } },
    });
    const res = await admin('put', `/menu/dishes/${id}/photo`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('x'));
    expect(res.body.error.code).toBe('DEMO');
    expect(await db.dishPhoto.count()).toBe(0);
  });
});

describe('The hourly reset', () => {
  const HALF_HOUR = 30 * 60 * 1000;
  afterEach(() => void vi.useRealTimers());

  it('runs at the start and on every full hour, and tells open pages', async () => {
    const live = createLive();
    const told = vi.spyOn(live, 'publish');
    // Half past, far from the next reset, because waiting below also moves this clock a little.
    const now = nextResetAt().getTime() - HALF_HOUR;
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'], now });
    await orderAt('T1');
    await startDemoResets(db, live);
    expect(await visitorOrders()).toBe(0);
    expect(told).not.toHaveBeenCalled();

    for (const hour of [1, 2]) {
      await orderAt('T1');
      vi.advanceTimersByTime(hour === 1 ? HALF_HOUR : 2 * HALF_HOUR);
      await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(2 * hour), 5_000);
      expect(await visitorOrders()).toBe(0);
    }
  });

  it('does not start on a database with a real restaurant', async () => {
    await db.restaurant.create({ data: { name: 'Real Kitchen', slug: 'real-kitchen' } });
    await expect(startDemoResets(db, createLive())).rejects.toThrow(/not a sample/);
  });
});

describe('Resetting', () => {
  it('removes everything visitors did and keeps people signed in', async () => {
    await resetDemoData(db);
    const before = await contents();
    expect((await orderAt('T1')).status).toBe(201);
    const { menu, tables } = sampleRestaurants[0]!;
    const dish = await db.menuItem.findFirstOrThrow({
      where: { name: menu[0]!.dishes[0]![0] },
    });
    await admin('patch', `/menu/dishes/${dish.id}`).send({
      name: 'Rude words',
      pricePaise: 1,
    });
    await admin('post', '/menu/categories').send({ name: 'Rude category' });
    await admin('put', '/billing/settings').send({
      businessName: 'Rude business',
      address: '',
      gstin: '',
      gstPercent: 0,
      waiterDiscountPercent: 100,
    });
    await admin('post', '/tables').send({ label: 'Extra', seats: 9 });
    const t2 = await db.diningTable.findFirstOrThrow({
      where: { label: tables[1]!.label, restaurant: { slug: 'saffron-court' } },
    });
    await admin('patch', `/tables/${t2.id}`).send({ seats: 50 });
    await admin('post', '/staff').send({
      name: 'New',
      email: 'new@example.com',
      role: 'WAITER',
      password: 'something else',
    });
    const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const booked = await visitor(
      'post',
      '/booking/restaurants/saffron-court/reservations',
    ).send({
      clientKey: crypto.randomUUID(),
      startsAt: new Date(`${day}T19:00:00+05:30`),
      people: 2,
      guestName: 'Meera Iyer',
      phone: '98765 43210',
    });
    expect(booked.status).toBe(201);
    expect(await contents()).not.toEqual(before);

    await resetDemoData(db);
    expect(await contents()).toEqual(before);
    expect((await admin('get', '/staff')).status).toBe(200);
    expect(await db.reservationSlot.count()).toBe(0);
    // Doing it again changes nothing.
    await resetDemoData(db);
    expect(await contents()).toEqual(before);
  });

  it('brings back tables and dishes that visitors deleted', async () => {
    await db.menuItem.deleteMany();
    await db.category.deleteMany();
    await db.diningTable.deleteMany();
    await resetDemoData(db);
    expect(await db.menuItem.count()).toBe(68);
    expect(await db.diningTable.count()).toBe(7);
  });

  it('never touches a database with a real restaurant', async () => {
    await orderAt('T1');
    await db.restaurant.create({ data: { name: 'Real Kitchen', slug: 'real-kitchen' } });
    const before = await contents();
    await expect(resetDemoData(db)).rejects.toThrow(/"Real Kitchen" is not a sample/);
    expect(await contents()).toEqual(before);
    expect(before.orders).toBe(1);
  });

  it('survives orders at the same moment', async () => {
    const [reset, ...orders] = await Promise.allSettled([
      resetDemoData(db),
      ...['T1', 'T2', 'T3', 'T4'].flatMap((table) => [orderAt(table), orderAt(table)]),
    ]);
    // Either side may have to give way, but nothing may be left half done.
    if (reset.status === 'rejected') await resetDemoData(db);
    expect(orders).toHaveLength(8);
    expect(await db.menuItem.count()).toBe(68);
    expect((await orderAt('T1')).status).toBe(201);
    const items = await db.orderItem.count({
      where: { order: { bill: { closedAt: null } } },
    });
    expect(items).toBe(await visitorOrders());
  });
});
