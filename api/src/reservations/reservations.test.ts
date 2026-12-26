import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { forRestaurant, type RestaurantData } from '../db/restaurant-data.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Attempt, type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role } from '../generated/prisma/client.js';
import { reserve } from './reservations.js';
import { canStartAt, DAY_MS, dateInIndia, SLOT_MS, startsOn } from './times.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let data: RestaurantData;
let visitor: Client;
let admin: Client;

const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));
const SAFFRON = '/booking/restaurants/saffron-court';
const tomorrow = dateInIndia(Date.now() + DAY_MS);
/** 19:00 in India tomorrow. */
const seven = new Date(`${tomorrow}T19:00:00+05:30`);
const later = (halfHours: number) => new Date(seven.getTime() + halfHours * SLOT_MS);

const booking = (more: object = {}) => ({
  clientKey: crypto.randomUUID(),
  startsAt: seven,
  people: 2,
  guestName: 'Meera Iyer',
  phone: '98765 43210',
  ...more,
});
const book = async (more: object = {}) => {
  const res = await visitor('post', `${SAFFRON}/reservations`).send(booking(more));
  expect(res.status).toBe(201);
  return res.body.token as string;
};
const isFreeAt = async (time: Date, people = 2) => {
  const res = await visitor('get', `${SAFFRON}?date=${tomorrow}&people=${people}`);
  return res.body.times.find(
    ({ startsAt }: { startsAt: string }) => startsAt === time.toISOString(),
  ).isFree as boolean;
};
const everything = () =>
  Promise.all([
    db.reservation.findMany({ orderBy: { id: 'asc' } }),
    db.reservationSlot.findMany({ orderBy: { id: 'asc' } }),
  ]);

/** Reads the truth from the database: no table may have two visits at the same time. */
const expectNoOverlaps = async () => {
  const active = await db.reservation.findMany({
    where: { cancelledAt: null },
    include: { slots: true },
  });
  for (const a of active) {
    expect(a.slots).toHaveLength(3);
    for (const b of active) {
      if (a.id === b.id || a.tableId !== b.tableId) continue;
      expect(a.startsAt >= b.endsAt || b.startsAt >= a.endsAt).toBe(true);
    }
  }
  return active;
};

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  const { id } = await db.restaurant.findUniqueOrThrow({
    where: { slug: 'saffron-court' },
  });
  data = forRestaurant(db, id);
  visitor = clientFor(app, '/api');
  admin = await staff('RESTAURANT_ADMIN');
});

afterAll(() => db.$disconnect());

describe('Booking at the same moment', () => {
  // Saffron Court has four tables: 2, 4, 4 and 6 seats.
  it('gives 40 people wanting one time only the four tables there are', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 40 }, () => reserve(data, booking())),
    );
    const refused = results.filter((result) => result.status === 'rejected');
    expect(refused).toHaveLength(36);
    for (const { reason } of refused)
      expect(reason).toMatchObject({ code: 'TIME_TAKEN' });

    const active = await expectNoOverlaps();
    expect(new Set(active.map(({ tableId }) => tableId)).size).toBe(4);
  });

  it('never overlaps visits that start half an hour apart', async () => {
    const starts = [-2, -1, 0, 1, 2].map(later);
    await Promise.allSettled(
      Array.from({ length: 40 }, (_, index) =>
        reserve(data, booking({ startsAt: starts[index % starts.length] })),
      ),
    );
    expect((await expectNoOverlaps()).length).toBeGreaterThanOrEqual(4);
  });

  it('books once when the same form is sent several times at once', async () => {
    const form = booking();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => reserve(data, form)),
    );
    expect(new Set(results.map(({ token }) => token)).size).toBe(1);
    expect(results.filter(({ isNew }) => isNew)).toHaveLength(1);
    expect(await db.reservation.count()).toBe(1);
  });

  it('is refused by the database itself, even if the code forgets to look', async () => {
    await book({ people: 6 });
    const slot = await db.reservationSlot.findFirstOrThrow();
    const { restaurantId, reservationId, tableId, startsAt } = slot;
    const claim = { restaurantId, reservationId, tableId };
    await expect(
      db.reservationSlot.create({ data: { ...claim, startsAt } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    // A slot that is not on a half hour could overlap without being equal.
    const crooked = new Date(startsAt.getTime() + 10 * 60_000);
    await expect(
      db.reservationSlot.create({ data: { ...claim, startsAt: crooked } }),
    ).rejects.toThrow(/reservation_slots_half_hours/);
  });
});

describe('Choosing a table and a time', () => {
  it('uses the smallest table that fits', async () => {
    await book({ people: 2 });
    await book({ people: 3 });
    await book({ people: 5 });
    const seats = await db.reservation.findMany({
      orderBy: { people: 'asc' },
      select: { table: { select: { seats: true } } },
    });
    expect(seats.map(({ table }) => table!.seats)).toEqual([2, 4, 6]);
  });

  it('closes every time that would overlap, and no others', async () => {
    await book({ people: 6 });
    for (const [halfHours, free] of [
      [-3, true],
      [-2, false],
      [0, false],
      [2, false],
      [3, true],
    ] as const) {
      expect(await isFreeAt(later(halfHours), 6), `${halfHours}`).toBe(free);
    }
    // Smaller groups still have other tables.
    expect(await isFreeAt(seven, 2)).toBe(true);
    // The next group can sit down the moment this one leaves.
    await book({ people: 6, startsAt: later(3) });
  });

  it('offers half hours from 12:00 to 21:00 in India, never in the past', () => {
    const noon = Date.parse('2027-03-10T12:00:00+05:30');
    const all = startsOn('2027-03-11', noon);
    expect(all).toHaveLength(19);
    expect(all[0]).toEqual(new Date('2027-03-11T12:00:00+05:30'));
    expect(all.at(-1)).toEqual(new Date('2027-03-11T21:00:00+05:30'));
    expect(startsOn('2027-03-10', noon)[0]).toEqual(
      new Date('2027-03-10T12:30:00+05:30'),
    );
    expect(startsOn('2027-03-09', noon)).toEqual([]);
    expect(startsOn('2027-04-09', noon)).toHaveLength(19);
    expect(startsOn('2027-04-10', noon)).toEqual([]);
    expect(canStartAt(new Date('2027-03-11T19:10:00+05:30'), noon)).toBe(false);
    // Just after midnight in India it is still the day before in UTC.
    expect(dateInIndia(Date.parse('2027-03-10T00:10:00+05:30'))).toBe('2027-03-10');
  });

  it('refuses times and details that make no sense', async () => {
    const past = new Date(seven.getTime() - 5 * DAY_MS);
    const attempts: [object, number][] = [
      [{ startsAt: past }, 409],
      [{ startsAt: new Date(seven.getTime() + 60_000) }, 409],
      [{ startsAt: 'tomorrow' }, 400],
      [{ people: 0 }, 400],
      [{ guestName: '  ' }, 400],
      [{ phone: 'call me' }, 400],
      [{ tableId: crypto.randomUUID() }, 400],
      [{ people: 7 }, 409],
    ];
    for (const [more, status] of attempts) {
      app = createApp({ db, secureCookies: false });
      const res = await clientFor(app, '/api')('post', `${SAFFRON}/reservations`).send(
        booking(more),
      );
      expect(res.status, JSON.stringify(more)).toBe(status);
    }
    expect(await db.reservation.count()).toBe(0);
    expect((await visitor('get', `${SAFFRON}?date=2027-02-31`)).status).toBe(400);
    expect((await visitor('get', '/booking/restaurants/nowhere')).status).toBe(404);
  });

  it('stops one visitor from booking the whole evening', async () => {
    const statuses: number[] = [];
    for (let count = 0; count < 11; count++) {
      const startsAt = later(-12 + count);
      const res = await visitor('post', `${SAFFRON}/reservations`).send(
        booking({ startsAt }),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(statuses[10]).toBe(429);
  });
});

describe('After booking', () => {
  it('shows the guest their reservation and lets them cancel it', async () => {
    const token = await book({ people: 6 });
    const address = `/booking/reservations/${token}`;
    const { reservation } = (await visitor('get', address)).body;
    expect(reservation).toEqual({
      guestName: 'Meera Iyer',
      people: 6,
      startsAt: seven.toISOString(),
      cancelledAt: null,
      restaurant: { name: 'Saffron Court', slug: 'saffron-court' },
    });

    expect((await visitor('post', `${address}/cancel`)).status).toBe(204);
    expect((await visitor('post', `${address}/cancel`)).status).toBe(204);
    expect((await visitor('get', address)).body.reservation.cancelledAt).not.toBeNull();
    expect(await db.reservationSlot.count()).toBe(0);
    await book({ people: 6 });
  });

  it('cannot be cancelled once it has started', async () => {
    const token = await book();
    await db.reservation.updateMany({ data: { startsAt: new Date(Date.now() - 1000) } });
    const res = await visitor('post', `/booking/reservations/${token}/cancel`);
    expect(res.body.error.code).toBe('ALREADY_STARTED');
    expect(await db.reservationSlot.count()).toBe(3);
  });

  it('shows staff who is coming', async () => {
    await book();
    const { reservations } = (await admin('get', '/reservations')).body;
    expect(reservations).toMatchObject([
      { tableLabel: 'T1', guestName: 'Meera Iyer', phone: '98765 43210', people: 2 },
    ]);

    const waiter = await staff('WAITER');
    const t1 = async () =>
      (await waiter('get', '/workspaces/waiter')).body.tables[0].reservations;
    // Tomorrow's guests would only be in the way today.
    expect(await t1()).toEqual([]);
    const soon = Date.now() + 1000;
    await db.reservation.updateMany({ data: { startsAt: new Date(soon) } });
    if (dateInIndia(soon) === dateInIndia()) {
      expect(await t1()).toMatchObject([{ guestName: 'Meera Iyer', people: 2 }]);
      expect(JSON.stringify(await t1())).not.toContain('98765');
    }

    const [{ id }] = reservations;
    await db.reservation.updateMany({ data: { startsAt: seven } });
    expect((await admin('post', `/reservations/${id}/cancel`)).status).toBe(204);
    expect((await admin('get', '/reservations')).body.reservations).toEqual([]);
  });

  it('keeps a booked table from being deleted, but not one with old reservations', async () => {
    const token = await book();
    const { id: tableId } = await db.diningTable.findFirstOrThrow({
      where: { label: 'T1', restaurantId: data.restaurantId },
    });
    const remove = () => admin('delete', `/tables/${tableId}`);
    expect((await remove()).body.error.code).toBe('TABLE_IN_USE');
    expect((await everything())[1]).toHaveLength(3);
    // A refused deletion must not have changed the reservation.
    expect((await everything())[0][0]!.tableId).toBe(tableId);

    await visitor('post', `/booking/reservations/${token}/cancel`);
    expect((await remove()).status).toBe(204);
    expect((await everything())[0]).toMatchObject([{ tableId: null, tableLabel: 'T1' }]);
  });
});

describe('Who can see and change reservations', () => {
  it('keeps other restaurants, other roles and visitors out', async () => {
    await book();
    const { id, token } = await db.reservation.findFirstOrThrow();
    const before = await everything();
    const attempts: Attempt[] = [
      ['get', '/reservations'],
      ['post', `/reservations/${id}/cancel`],
    ];
    const people: [Client, number, number][] = [
      [clientFor(app, '/api'), 401, 401],
      [await staff('KITCHEN'), 403, 403],
      [await staff('WAITER'), 403, 403],
      [await staff('RESTAURANT_ADMIN', 'coastal-leaf'), 200, 404],
    ];
    for (const [client, list, cancel] of people) {
      const answers = [];
      for (const [method, path] of attempts) answers.push(await client(method, path));
      expect(answers.map(({ status }) => status)).toEqual([list, cancel]);
      expect(JSON.stringify(answers.map(({ body }) => body))).not.toContain('Meera');
    }
    // The secret part of the address is the only way in, and an id is not that.
    expect((await visitor('get', `/booking/reservations/${id}`)).status).toBe(404);
    expect((await visitor('post', `/booking/reservations/${id}/cancel`)).status).toBe(
      404,
    );
    // Free times are public, but never who booked or the secret address.
    const times = JSON.stringify(
      (await visitor('get', `${SAFFRON}?date=${tomorrow}`)).body,
    );
    for (const secret of ['Meera', '98765', token, id])
      expect(times).not.toContain(secret);
    expect(await everything()).toEqual(before);
  });

  it('never seats a guest in another restaurant', async () => {
    await book();
    const all = await db.reservation.findMany({ include: { table: true } });
    expect(all.map(({ table }) => table!.restaurantId)).toEqual([data.restaurantId]);
    const coastal = await visitor(
      'get',
      `/booking/restaurants/coastal-leaf?date=${tomorrow}`,
    );
    expect(coastal.body.times.every(({ isFree }: { isFree: boolean }) => isFree)).toBe(
      true,
    );
  });
});

describe('A restaurant’s own page', () => {
  it('shows the menu and rooms, and nothing private', async () => {
    await book();
    const res = await visitor('get', `${SAFFRON}/home`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      restaurant: 'Saffron Court',
      city: 'Jaipur',
      takesReservations: true,
      popular: [],
    });
    expect(res.body.categories[0].name).toBe('Starters');
    expect(res.body.rooms.map(({ name }: { name: string }) => name)).toEqual([
      'Courtyard Double',
      'Family Room',
      'Terrace Suite',
    ]);
    const { qrToken } = await db.diningTable.findFirstOrThrow({ where: { label: 'T1' } });
    for (const secret of ['Meera', '98765', 'saffron.example.com', 'GSTIN', qrToken]) {
      expect(res.text).not.toContain(secret);
    }
  });

  it('does not exist for an unknown restaurant', async () => {
    const res = await visitor('get', '/booking/restaurants/nowhere/home');
    expect(res.status).toBe(404);
  });

  it('gives no photo of another restaurant', async () => {
    const dish = await db.menuItem.findFirstOrThrow({
      where: { restaurant: { slug: 'coastal-leaf' } },
    });
    const { id } = await db.dishPhoto.create({
      data: {
        restaurantId: dish.restaurantId,
        menuItemId: dish.id,
        webp: Buffer.from('photo'),
      },
    });
    expect((await visitor('get', `${SAFFRON}/photos/${id}`)).status).toBe(404);
    const own = `/booking/restaurants/coastal-leaf/photos/${id}`;
    expect((await visitor('get', own)).status).toBe(200);
  });
});
