import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role } from '../generated/prisma/client.js';
import { closeBill } from '../orders/orders.js';
import { addDays, toDate, today } from '../rooms/dates.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let visitor: Client;
const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  visitor = clientFor(app, '/api');
});
afterAll(() => db.$disconnect());

/** An order that was served and paid, unless asked otherwise. */
const visit = async ({ isPaid = true, daysAgo = 0 } = {}) => {
  const table = await db.diningTable.findFirstOrThrow({
    where: { restaurant: { slug: 'saffron-court' }, label: 'T1' },
  });
  const { id: tableId, restaurantId, qrToken } = table;
  const dish = await db.menuItem.findFirstOrThrow({ where: { restaurantId } });
  const clientKey = crypto.randomUUID();
  const sent = await visitor('post', `/guest/${qrToken}/orders`).send({
    clientKey,
    note: '',
    totalPaise: dish.pricePaise,
    items: [{ dishId: dish.id, quantity: 1 }],
  });
  expect(sent.status).toBe(201);
  await db.order.updateMany({ where: { clientKey }, data: { status: 'SERVED' } });
  if (isPaid) {
    const { id } = await db.bill.findFirstOrThrow({ where: { openTableId: tableId } });
    const { totalPaise } = (await visitor('get', `/guest/${qrToken}`)).body;
    await closeBill(forRestaurant(db, restaurantId), id, {
      totalPaise,
      paymentMethod: 'UPI',
      closedBy: 'Rohan',
    });
    const closedAt = new Date(Date.now() - daysAgo * 86_400_000);
    if (daysAgo) await db.bill.update({ where: { id }, data: { closedAt } });
  }
  return { qrToken, clientKey };
};
const review = (qrToken: string, orderKey: string, more: object = {}) =>
  visitor('post', `/guest/${qrToken}/review`).send({
    orderKey,
    rating: 4,
    comment: 'Good dal.',
    ...more,
  });
const onThePage = async () =>
  (await visitor('get', '/booking/restaurants/saffron-court/home')).body.reviews;

describe('Reviews', () => {
  it('lets a guest who paid write one', async () => {
    const { qrToken, clientKey } = await visit();
    expect((await review(qrToken, clientKey)).status).toBe(204);
    expect((await review(qrToken, clientKey)).body.error.code).toBe('REVIEWED');
    const { average, count, latest } = await onThePage();
    expect([average, count]).toEqual([4, 1]);
    expect(Object.keys(latest[0]).sort()).toEqual(
      ['comment', 'createdAt', 'id', 'isStay', 'rating'].sort(),
    );
  });

  it('refuses people who have not paid, or not eaten here lately', async () => {
    const old = await visit({ daysAgo: 8 });
    expect((await review(old.qrToken, old.clientKey)).status).toBe(409);
    expect((await review(old.qrToken, crypto.randomUUID())).status).toBe(409);

    // A real visit at one table doesn't count at another.
    const { clientKey } = await visit();
    const elsewhere = await db.diningTable.findFirstOrThrow({
      where: { restaurant: { slug: 'coastal-leaf' } },
    });
    expect((await review(elsewhere.qrToken, clientKey)).status).toBe(409);
    const open = await visit({ isPaid: false });
    expect((await review(open.qrToken, open.clientKey)).status).toBe(409);
    expect(await db.review.count()).toBe(0);
  });

  it('needs 1 to 5 stars', async () => {
    const { qrToken, clientKey } = await visit();
    for (const more of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }]) {
      expect((await review(qrToken, clientKey, more)).status).toBe(400);
    }
  });

  it('lets hotel guests write one from the day they arrive', async () => {
    const room = await db.room.findFirstOrThrow({ where: { label: '101' } });
    const stay = async (from: number, to: number) =>
      db.stay.create({
        data: {
          restaurantId: room.restaurantId,
          roomId: room.id,
          roomLabel: '101',
          roomTypeName: 'Courtyard Double',
          clientKey: crypto.randomUUID(),
          guestName: 'Meera',
          phone: '98765 43210',
          guests: 1,
          checkIn: toDate(addDays(today(), from)),
          checkOut: toDate(addDays(today(), to)),
          totalPaise: 100,
        },
      });
    const send = (token: string) =>
      visitor('post', `/stays/booking/${token}/review`).send({ rating: 5 });
    const canReview = async (token: string) =>
      (await visitor('get', `/stays/booking/${token}`)).body.stay.canReview;

    const [later, now] = [await stay(1, 2), await stay(0, 1)];
    expect(await canReview(later.token)).toBe(false);
    expect((await send(later.token)).status).toBe(409);
    expect(await canReview(now.token)).toBe(true);
    expect((await send(now.token)).status).toBe(204);
    expect(await canReview(now.token)).toBe(false);
    expect((await send(now.token)).status).toBe(409);
  });

  it('lets an admin hide a comment but not its stars', async () => {
    const { qrToken, clientKey } = await visit();
    await review(qrToken, clientKey, { rating: 1, comment: 'Rude words' });
    const { id } = await db.review.findFirstOrThrow();

    const hide = async (client: Client) =>
      (await client('patch', `/reviews/${id}`).send({ isHidden: true })).status;
    expect(await hide(visitor)).toBe(401);
    expect(await hide(await staff('WAITER'))).toBe(403);
    expect(await hide(await staff('RESTAURANT_ADMIN', 'coastal-leaf'))).toBe(404);
    expect((await onThePage()).latest).toHaveLength(1);

    const admin = await staff('RESTAURANT_ADMIN');
    expect(await hide(admin)).toBe(204);
    expect(await onThePage()).toEqual({ average: 1, count: 1, latest: [] });
    const { body } = await admin('get', '/reviews');
    expect(body.reviews).toMatchObject([{ comment: 'Rude words', isHidden: true }]);
  });
});
