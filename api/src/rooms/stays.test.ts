import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { forRestaurant, type RestaurantData } from '../db/restaurant-data.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Attempt, type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role, RoomType } from '../generated/prisma/client.js';
import { addDays, canStay, nightsOf, toDate, today } from './dates.js';
import { bookStay, priceOf } from './stays.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let data: RestaurantData;
let double: RoomType;
let visitor: Client;
let admin: Client;

const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));
const day = (offset: number) => addDays(today(), offset);
const typeNamed = (name: string) => db.roomType.findFirstOrThrow({ where: { name } });

/** Three nights in the Courtyard Double, which has three rooms, unless asked otherwise. */
const wanted = (
  more: { from?: number; nights?: number; [key: string]: unknown } = {},
) => {
  const { from = 10, nights = 3, ...rest } = more;
  return {
    clientKey: crypto.randomUUID(),
    checkIn: day(from),
    checkOut: day(from + nights),
    guests: 2,
    guestName: 'Meera Iyer',
    phone: '98765 43210',
    totalPaise: double.pricePaise * nights,
    ...rest,
  };
};
const send = (more: Parameters<typeof wanted>[0] = {}, id = double.id) =>
  visitor('post', `/stays/rooms/${id}`).send(wanted(more));
const book = async (more: Parameters<typeof wanted>[0] = {}) => {
  const res = await send(more);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.token as string;
};
const search = async (from = 10, nights = 3, guests = 2) => {
  const query = `checkIn=${day(from)}&checkOut=${day(from + nights)}&guests=${guests}`;
  const res = await visitor('get', `/stays/search?${query}`);
  expect(res.status).toBe(200);
  return res.body.rooms as { id: string; name: string; roomsLeft: number }[];
};
const left = async (from: number, nights: number) =>
  (await search(from, nights)).find(({ id }) => id === double.id)!.roomsLeft;
const everything = () =>
  Promise.all([
    db.roomType.findMany({ orderBy: { id: 'asc' } }),
    db.room.findMany({ orderBy: { id: 'asc' } }),
    db.stay.findMany({ orderBy: { id: 'asc' } }),
    db.stayNight.findMany({ orderBy: { id: 'asc' } }),
  ]);

/** Reads the truth from the database: no room may have two guests on one night. */
const expectNoOverlaps = async () => {
  const stays = await db.stay.findMany({
    where: { cancelledAt: null },
    include: { nights: true },
  });
  for (const a of stays) {
    expect(a.nights).toHaveLength(nightsOf(a.checkIn, a.checkOut).length);
    for (const b of stays) {
      if (a.id === b.id || a.roomId !== b.roomId) continue;
      expect(a.checkIn >= b.checkOut || b.checkIn >= a.checkOut).toBe(true);
    }
  }
  return stays;
};

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  const { id } = await db.restaurant.findUniqueOrThrow({
    where: { slug: 'saffron-court' },
  });
  data = forRestaurant(db, id);
  double = await typeNamed('Courtyard Double');
  visitor = clientFor(app, '/api');
  admin = await staff('RESTAURANT_ADMIN');
});

afterAll(() => db.$disconnect());

describe('Booking rooms at the same moment', () => {
  it('gives 40 people wanting the same nights only the three rooms there are', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 40 }, () => bookStay(data, double.id, wanted())),
    );
    const refused = results.filter((result) => result.status === 'rejected');
    expect(refused).toHaveLength(37);
    for (const { reason } of refused)
      expect(reason).toMatchObject({ code: 'ROOM_TAKEN' });
    const stays = await expectNoOverlaps();
    expect(new Set(stays.map(({ roomId }) => roomId)).size).toBe(3);
  });

  it('never overlaps stays that start on different days', async () => {
    await Promise.allSettled(
      Array.from({ length: 40 }, (_, index) =>
        bookStay(data, double.id, wanted({ from: 10 + (index % 5) })),
      ),
    );
    expect((await expectNoOverlaps()).length).toBeGreaterThanOrEqual(3);
  });

  it('books once when the same form is sent several times at once', async () => {
    const form = wanted();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => bookStay(data, double.id, form)),
    );
    expect(new Set(results.map(({ token }) => token)).size).toBe(1);
    expect(await db.stay.count()).toBe(1);
  });

  it('is refused by the database itself, even if the code forgets to look', async () => {
    await book();
    const { restaurantId, stayId, roomId, night } = await db.stayNight.findFirstOrThrow();
    await expect(
      db.stayNight.create({ data: { restaurantId, stayId, roomId, night } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('Finding a room', () => {
  it('compares every place, cheapest first, with the price of the whole stay', async () => {
    const { body } = await visitor('get', '/stays/search');
    expect(body).toMatchObject({ checkIn: today(), checkOut: day(1), guests: 2 });
    const rooms = await search();
    expect(rooms.map(({ name }) => name)).toEqual([
      'Courtyard Double',
      'Backwater Double',
      'Family Room',
      'Terrace Suite',
    ]);
    expect(rooms[0]).toMatchObject({
      place: { name: 'Saffron Court', city: 'Jaipur' },
      totalPaise: 3 * 3200_00,
      roomsLeft: 3,
    });
    expect((await search(10, 3, 4)).map(({ name }) => name)).toEqual(['Family Room']);
  });

  it('counts a room as free only if it is free every night', async () => {
    await book();
    for (const [from, nights, free] of [
      [7, 3, 3],
      [8, 3, 2],
      [11, 1, 2],
      [5, 20, 2],
      [13, 2, 3],
    ] as const) {
      expect(await left(from, nights), `${from}+${nights}`).toBe(free);
    }
  });

  it('lets the next guest arrive on the day the last one leaves', async () => {
    for (let count = 0; count < 3; count++) await book();
    expect((await send()).body.error.code).toBe('ROOM_TAKEN');
    await book({ from: 13 });
    await book({ from: 7 });
  });

  it('shows nothing about other guests', async () => {
    const token = await book();
    const text = JSON.stringify(await search());
    for (const secret of ['Meera', '98765', token]) expect(text).not.toContain(secret);
  });

  it('knows which dates can be booked', () => {
    const now = Date.parse('2027-03-10T00:10:00+05:30');
    expect(canStay('2027-03-10', '2027-03-11', now)).toBe(true);
    expect(canStay('2027-03-09', '2027-03-11', now)).toBe(false);
    expect(canStay('2027-03-10', '2027-03-10', now)).toBe(false);
    expect(canStay('2027-03-10', '2027-04-09', now)).toBe(true);
    expect(canStay('2027-03-10', '2027-04-10', now)).toBe(false);
    expect(canStay('2028-03-08', '2028-03-10', now)).toBe(false);
  });

  it('refuses dates and details that make no sense', async () => {
    const attempts: [Parameters<typeof wanted>[0], number][] = [
      [{ from: -1 }, 409],
      [{ nights: 0 }, 409],
      [{ nights: 31 }, 409],
      [{ from: 400 }, 409],
      [{ guests: 3 }, 409],
      [{ totalPaise: 100 }, 409],
      [{ checkIn: '2027-02-31' }, 400],
      [{ guests: 0 }, 400],
      [{ guestName: ' ' }, 400],
      [{ phone: 'call me' }, 400],
      [{ roomId: crypto.randomUUID() }, 400],
    ];
    for (const [more, status] of attempts) {
      app = createApp({ db, secureCookies: false });
      visitor = clientFor(app, '/api');
      expect((await send(more)).status, JSON.stringify(more)).toBe(status);
    }
    expect(await db.stay.count()).toBe(0);
    expect((await send({}, crypto.randomUUID())).status).toBe(404);
    for (const query of [
      `checkIn=${day(3)}&checkOut=${day(2)}`,
      'checkIn=soon',
      'guests=99',
    ]) {
      expect((await visitor('get', `/stays/search?${query}`)).status, query).toBe(400);
    }
  });

  it('stops one visitor from filling the hotel', async () => {
    const statuses: number[] = [];
    for (let count = 0; count < 11; count++) {
      statuses.push((await send({ from: 10 + 3 * count })).status);
    }
    expect(statuses).toEqual([...Array(10).fill(201), 429]);
  });
});

describe('After booking a room', () => {
  it('shows the guest their stay and lets them cancel it', async () => {
    const address = `/stays/booking/${await book()}`;
    const { stay } = (await visitor('get', address)).body;
    expect(stay).toMatchObject({
      place: { name: 'Saffron Court', slug: 'saffron-court', city: 'Jaipur' },
      roomTypeName: 'Courtyard Double',
      roomLabel: '101',
      checkIn: day(10),
      checkOut: day(13),
      totalPaise: 9600_00,
      canCancel: true,
    });
    expect((await visitor('post', `${address}/cancel`)).status).toBe(204);
    expect((await visitor('post', `${address}/cancel`)).status).toBe(204);
    expect((await visitor('get', address)).body.stay.canCancel).toBe(false);
    expect(await left(10, 3)).toBe(3);
  });

  it('keeps the price the guest agreed to', async () => {
    const token = await book();
    const change = { pricePaise: 9999_00 };
    expect((await admin('patch', `/hotel/types/${double.id}`).send(change)).status).toBe(
      204,
    );
    const { stay } = (await visitor('get', `/stays/booking/${token}`)).body;
    expect(stay.totalPaise).toBe(9600_00);
    expect((await send()).body.error.code).toBe('PRICE_CHANGED');
  });

  it('can be cancelled on the day of arrival only by the hotel', async () => {
    const token = await book({ from: 0 });
    const res = await visitor('post', `/stays/booking/${token}/cancel`);
    expect(res.body.error.code).toBe('TOO_LATE');
    const { id } = await db.stay.findFirstOrThrow();
    expect((await admin('post', `/hotel/stays/${id}/cancel`)).status).toBe(204);
    expect(await db.stayNight.count()).toBe(0);
  });
});

describe('Managing rooms', () => {
  const newType = {
    name: 'Attic Single',
    beds: '1 single bed',
    sleeps: 1,
    pricePaise: 1500_00,
    amenities: ['WIFI', 'WIFI'],
  };

  it('adds a type and a room that guests can book at once', async () => {
    const { id } = (await admin('post', '/hotel/types').send(newType)).body;
    expect((await search(10, 3, 1)).some(({ name }) => name === newType.name)).toBe(
      false,
    );
    const rooms = `/hotel/types/${id}/rooms`;
    expect((await admin('post', rooms).send({ label: '301' })).status).toBe(201);
    expect((await admin('post', rooms).send({ label: '101' })).status).toBe(409);
    expect((await search(10, 3, 1))[0]).toMatchObject({
      name: newType.name,
      amenities: ['WIFI'],
      roomsLeft: 1,
    });
  });

  it('refuses details that make no sense', async () => {
    for (const more of [
      { name: ' ' },
      { sleeps: 0 },
      { sleeps: 11 },
      { pricePaise: 0 },
      { amenities: ['HELIPAD'] },
      { restaurantId: crypto.randomUUID() },
    ]) {
      const res = await admin('post', '/hotel/types').send({ ...newType, ...more });
      expect(res.status, JSON.stringify(more)).toBe(400);
    }
  });

  it('never deletes a room that someone has booked', async () => {
    const token = await book();
    const { roomId } = await db.stay.findFirstOrThrow();
    const remove = () => admin('delete', `/hotel/rooms/${roomId}`);
    expect((await remove()).body.error.code).toBe('ROOM_IN_USE');
    expect((await admin('delete', `/hotel/types/${double.id}`)).status).toBe(409);
    expect(await db.stayNight.count()).toBe(3);

    await visitor('post', `/stays/booking/${token}/cancel`);
    expect((await remove()).status).toBe(204);
    expect(await db.stay.findFirstOrThrow()).toMatchObject({
      roomId: null,
      roomLabel: '101',
    });
  });

  it('keeps past stays when their room is deleted', async () => {
    await book({ from: 0 });
    const { id, roomId } = await db.stay.findFirstOrThrow();
    const dates = { checkIn: toDate(day(-3)), checkOut: toDate(today()) };
    await db.stay.update({ where: { id }, data: dates });
    expect((await admin('delete', `/hotel/rooms/${roomId}`)).status).toBe(204);
    expect(await db.stay.count()).toBe(1);
  });

  it('shows the admin who is coming, and nobody from another hotel', async () => {
    await book();
    const { types, stays } = (await admin('get', '/hotel')).body;
    expect(types).toHaveLength(3);
    expect(stays).toMatchObject([{ guestName: 'Meera Iyer', checkIn: day(10) }]);
    const other = (
      await (
        await staff('RESTAURANT_ADMIN', 'coastal-leaf')
      )('get', '/hotel')
    ).body;
    expect(other.stays).toEqual([]);
    expect(JSON.stringify(other)).not.toContain('Courtyard');
  });
});

describe('Attacks on rooms', () => {
  const changesTo = (type: string, room: string, stay: string): Attempt[] => [
    ['patch', `/hotel/types/${type}`, { name: 'Taken over' }],
    ['delete', `/hotel/types/${type}`],
    ['post', `/hotel/types/${type}/rooms`, { label: '999' }],
    ['delete', `/hotel/rooms/${room}`],
    ['post', `/hotel/stays/${stay}/cancel`],
  ];

  it("cannot use another hotel's real ids", async () => {
    await book();
    const stay = await db.stay.findFirstOrThrow();
    const before = await everything();
    const other = await staff('RESTAURANT_ADMIN', 'coastal-leaf');
    for (const [method, path, body] of changesTo(double.id, stay.roomId!, stay.id)) {
      expect((await other(method, path).send(body)).status, `${method} ${path}`).toBe(
        404,
      );
    }
    expect(await everything()).toEqual(before);
  });

  it('are refused for other roles and visitors', async () => {
    await book();
    const stay = await db.stay.findFirstOrThrow();
    const before = await everything();
    const attempts: Attempt[] = [
      ['get', '/hotel'],
      ['post', '/hotel/types', {}],
      ...changesTo(double.id, stay.roomId!, stay.id),
    ];
    const clients: [Client, number][] = [
      [visitor, 401],
      [await staff('WAITER'), 403],
      [await staff('KITCHEN'), 403],
    ];
    for (const [client, status] of clients) {
      for (const [method, path, body] of attempts) {
        expect((await client(method, path).send(body)).status, path).toBe(status);
      }
    }
    // The id of a stay is not the secret that opens it.
    expect((await visitor('get', `/stays/booking/${stay.id}`)).status).toBe(404);
    expect(await everything()).toEqual(before);
  });
});

describe('Weekend prices', () => {
  const type = { pricePaise: 5000, weekendPricePaise: 7000 };
  const nights = (from: string, to: string) => nightsOf(toDate(from), toDate(to));

  it('count for the nights that start on Friday and Saturday', () => {
    // 1 January 2027 is a Friday.
    expect(priceOf(type, nights('2027-01-01', '2027-01-03'))).toBe(14_000);
    expect(priceOf(type, nights('2026-12-31', '2027-01-04'))).toBe(24_000);
    expect(priceOf(type, nights('2027-01-03', '2027-01-08'))).toBe(25_000);
    const plain = { ...type, weekendPricePaise: null };
    expect(priceOf(plain, nights('2027-01-01', '2027-01-03'))).toBe(10_000);
  });

  it('are shown in the search and asked for when booking', async () => {
    const family = await typeNamed('Family Room');
    // Seven nights always hold one Friday and one Saturday.
    const totalPaise = family.pricePaise * 5 + family.weekendPricePaise! * 2;
    const found = (await search(10, 7)).find(({ id }) => id === family.id);
    expect(found).toMatchObject({ totalPaise });
    const plain = { nights: 7, totalPaise: family.pricePaise * 7 };
    expect((await send(plain, family.id)).status).toBe(409);
    expect((await send({ nights: 7, totalPaise }, family.id)).status).toBe(201);
  });
});
