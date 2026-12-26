import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { MenuItem, Role } from '../generated/prisma/client.js';
import { addDays, toDate, today } from './dates.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let visitor: Client;
let waiter: Client;
let dish: MenuItem;

const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));
const roomNamed = (label: string) => db.room.findFirstOrThrow({ where: { label } });

/** A stay counted in days from today, saved directly because guests can't book the past. */
const stayIn = async (label: string, from: number, to: number, phone = '98765 43210') => {
  const { id: roomId, restaurantId } = await roomNamed(label);
  return db.stay.create({
    data: {
      restaurantId,
      roomId,
      roomLabel: label,
      roomTypeName: 'Courtyard Double',
      clientKey: crypto.randomUUID(),
      guestName: 'Meera Iyer',
      phone,
      guests: 2,
      checkIn: toDate(addDays(today(), from)),
      checkOut: toDate(addDays(today(), to)),
      totalPaise: 100,
    },
  });
};
const enter = async (label: string, digits: unknown) =>
  visitor('post', `/room/${(await roomNamed(label)).qrToken}/enter`).send({ digits });
const order = (token: string, quantity = 1) =>
  visitor('post', `/guest/${token}/orders`).send({
    clientKey: crypto.randomUUID(),
    note: '',
    totalPaise: dish.pricePaise * quantity,
    items: [{ dishId: dish.id, quantity }],
  });
const rooms = async (client = waiter) =>
  (await client('get', '/workspaces/waiter')).body.rooms;

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  visitor = clientFor(app, '/api');
  waiter = await staff('WAITER');
  dish = await db.menuItem.findFirstOrThrow({
    where: { restaurant: { slug: 'saffron-court' } },
  });
});

afterAll(() => db.$disconnect());

describe('The code in a hotel room', () => {
  it('names the room and says nothing about who is staying there', async () => {
    const stay = await stayIn('101', 0, 2);
    const { qrToken } = await roomNamed('101');
    const res = await visitor('get', `/room/${qrToken}`);
    expect(res.body).toEqual({ restaurant: 'Saffron Court', room: '101' });
    expect((await visitor('get', `/guest/${qrToken}`)).status).toBe(404);

    // An empty room and wrong digits get the same answer.
    const [wrong, empty] = [await enter('101', '0000'), await enter('102', '0000')];
    expect(wrong.status).toBe(403);
    expect(wrong.body).toEqual(empty.body);

    const right = await enter('101', '3210');
    expect(right.body).toEqual({ token: stay.orderToken });
    // The secret for ordering must not open the booking, where the stay can be cancelled.
    expect((await visitor('get', `/stays/booking/${stay.orderToken}`)).status).toBe(404);
  });

  it('lets in only guests who are here today', async () => {
    await stayIn('101', -3, -1, '98765 41111');
    await stayIn('101', 1, 3, '98765 42222');
    const cancelled = await stayIn('102', 0, 2);
    await db.stay.update({
      where: { id: cancelled.id },
      data: { cancelledAt: new Date() },
    });
    for (const digits of ['1111', '2222']) {
      expect((await enter('101', digits)).status).toBe(403);
    }
    expect((await enter('102', '3210')).status).toBe(403);
    expect((await enter('102', '32')).status).toBe(400);
  });

  it('keeps two guests apart when one leaves as the other arrives', async () => {
    const leaving = await stayIn('101', -2, 0, '98765 41111');
    const arriving = await stayIn('101', 0, 2, '98765 42222');
    expect((await enter('101', '1111')).body.token).toBe(leaving.orderToken);
    expect((await enter('101', '2222')).body.token).toBe(arriving.orderToken);

    expect((await order(leaving.orderToken)).status).toBe(201);
    expect((await visitor('get', `/guest/${arriving.orderToken}`)).body.orders).toEqual(
      [],
    );
  });

  it('stops guessing after a few wrong tries, for that room only', async () => {
    await stayIn('101', 0, 2);
    await stayIn('102', 0, 2);
    for (let i = 0; i < 5; i++) await enter('101', `000${i}`);
    expect((await enter('101', '3210')).status).toBe(429);
    expect((await enter('102', '3210')).status).toBe(200);
  });

  it('can be replaced by an admin of the same hotel only', async () => {
    const { id, qrToken } = await roomNamed('101');
    const replace = (client: Client) => client('post', `/hotel/rooms/${id}/new-code`);
    expect((await replace(await staff('RESTAURANT_ADMIN', 'coastal-leaf'))).status).toBe(
      404,
    );
    expect((await replace(waiter)).status).toBe(403);
    const admin = await staff('RESTAURANT_ADMIN');
    expect((await replace(admin)).status).toBe(204);
    expect((await visitor('get', `/room/${qrToken}`)).status).toBe(404);

    const { body } = await admin('get', '/tables/codes');
    expect(body.rooms).toHaveLength(6);
    expect(body.rooms[0]).toMatchObject({ id, label: '101' });
    expect(body.rooms[0].qrToken).not.toBe(qrToken);
    expect((await waiter('get', '/tables/codes')).status).toBe(403);
  });
});

describe('Ordering to a room', () => {
  it('goes from the room to a paid bill', async () => {
    const { id, orderToken } = await stayIn('101', 0, 2);
    expect(await rooms()).toEqual([]);
    expect((await order(orderToken, 2)).status).toBe(201);
    expect((await order(orderToken)).status).toBe(201);
    expect(await db.bill.count()).toBe(1);

    const kitchen = await staff('KITCHEN');
    const { orders } = (await kitchen('get', '/workspaces/kitchen')).body;
    expect(orders).toHaveLength(2);
    expect(orders[0]).toMatchObject({ table: 'Room 101', isRoom: true });
    for (const { id: orderId } of orders) {
      for (const status of ['PREPARING', 'READY']) {
        await kitchen('patch', `/kitchen/orders/${orderId}`).send({ status });
      }
      await waiter('patch', `/waiter/orders/${orderId}`).send({ status: 'SERVED' });
    }

    const [room] = await rooms();
    expect(room).toMatchObject({ id, label: 'Room 101', guestName: 'Meera Iyer' });
    const { id: billId, totalPaise } = room.bill;
    const paid = await waiter('post', `/waiter/bills/${billId}/close`).send({
      totalPaise,
      paymentMethod: 'UPI',
    });
    expect(paid.status).toBe(204);
    expect(await rooms()).toEqual([]);
    expect((await visitor('get', `/guest/${orderToken}`)).body.orders).toEqual([]);
    const receipt = await waiter('get', `/bills/${billId}`);
    expect(JSON.stringify(receipt.body)).toContain('Room 101');

    expect((await order(orderToken)).status).toBe(201);
    expect(await db.bill.count()).toBe(2);
  });

  it('puts first orders sent at the same moment on one bill', async () => {
    const { orderToken } = await stayIn('101', 0, 2);
    const answers = await Promise.all(Array.from({ length: 4 }, () => order(orderToken)));
    expect(answers.map(({ status }) => status)).toEqual([201, 201, 201, 201]);
    expect(await db.bill.count()).toBe(1);
  });

  it('is closed before arrival, after leaving and after cancelling', async () => {
    const early = await stayIn('101', 1, 2);
    const late = await stayIn('102', -3, -1);
    const cancelled = await stayIn('103', 0, 2);
    await db.stay.update({
      where: { id: cancelled.id },
      data: { cancelledAt: new Date() },
    });
    for (const { orderToken } of [early, late, cancelled]) {
      expect((await order(orderToken)).status).toBe(403);
      expect((await visitor('get', `/guest/${orderToken}`)).status).toBe(403);
    }
  });

  it('shows the link on the booking page only during the stay', async () => {
    const now = await stayIn('101', 0, 2);
    const later = await stayIn('102', 1, 2);
    const read = async (token: string) =>
      (await visitor('get', `/stays/booking/${token}`)).body.stay.orderToken;
    expect(await read(now.token)).toBe(now.orderToken);
    expect(await read(later.token)).toBeNull();
  });

  it('lets the guest call a waiter of this hotel', async () => {
    const { id, orderToken } = await stayIn('101', 0, 2);
    expect((await visitor('post', `/guest/${orderToken}/call`)).status).toBe(204);
    expect(await rooms()).toMatchObject([{ id, bill: null }]);
    const other = await staff('WAITER', 'coastal-leaf');
    expect(await rooms(other)).toEqual([]);
    expect((await other('post', `/waiter/stays/${id}/answer`)).status).toBe(404);
    expect((await waiter('post', `/waiter/stays/${id}/answer`)).status).toBe(204);
    expect(await rooms()).toEqual([]);
  });
});

it('the database refuses a bill for both a table and a room', async () => {
  const { id, restaurantId } = await stayIn('101', 0, 2);
  const table = await db.diningTable.findFirstOrThrow({ where: { restaurantId } });
  await expect(
    db.bill.create({
      data: {
        restaurantId,
        tableLabel: 'Both',
        tableId: table.id,
        openTableId: table.id,
        stayId: id,
        openStayId: id,
      },
    }),
  ).rejects.toThrow(/bills_table_or_stay/);
});
