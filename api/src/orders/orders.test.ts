import type { AddressInfo } from 'node:net';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Attempt, type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { MenuItem, Role } from '../generated/prisma/client.js';
import { startOfDayInIndia } from '../reservations/times.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));
const guestAt = async (label: string, slug = 'saffron-court') => {
  const { qrToken } = await db.diningTable.findFirstOrThrow({
    where: { label, restaurant: { slug } },
  });
  return clientFor(app, `/api/guest/${qrToken}`);
};
const dishesOf = (slug: string) =>
  db.menuItem.findMany({ where: { restaurant: { slug } }, orderBy: { name: 'asc' } });

let guest: Client;
let kitchen: Client;
let waiter: Client;
let dishes: MenuItem[];

const orderOf = (lines: [MenuItem, number][], more: object = {}) => ({
  clientKey: crypto.randomUUID(),
  totalPaise: lines.reduce((sum, [dish, count]) => sum + dish.pricePaise * count, 0),
  items: lines.map(([dish, quantity]) => ({ dishId: dish.id, quantity })),
  ...more,
});
const place = async (client: Client, order = orderOf([[dishes[0]!, 1]])) => {
  const res = await client('post', '/orders').send(order);
  expect(res.status).toBe(201);
  return res.body.id as string;
};
const setStatus = (client: Client, area: string, id: string, status: string) =>
  client('patch', `/${area}/orders/${id}`).send({ status });
const serve = async (id: string) => {
  expect((await setStatus(kitchen, 'kitchen', id, 'PREPARING')).status).toBe(204);
  expect((await setStatus(kitchen, 'kitchen', id, 'READY')).status).toBe(204);
  expect((await setStatus(waiter, 'waiter', id, 'SERVED')).status).toBe(204);
};
const tableT1 = async () =>
  (await waiter('get', '/workspaces/waiter')).body.tables.find(
    ({ label }: { label: string }) => label === 'T1',
  );
const pay = (id: string, totalPaise: number, paymentMethod: string | null = 'UPI') =>
  waiter('post', `/waiter/bills/${id}/close`).send({ totalPaise, paymentMethod });

const everything = () =>
  Promise.all([
    db.bill.findMany({ orderBy: { id: 'asc' } }),
    db.order.findMany({ orderBy: { id: 'asc' } }),
    db.orderItem.findMany({ orderBy: { id: 'asc' } }),
  ]);

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  // GST and discounts have their own tests, so totals here are plain sums.
  await db.billingSettings.deleteMany();
  app = createApp({ db, secureCookies: false });
  dishes = await dishesOf('saffron-court');
  guest = await guestAt('T1');
  kitchen = await staff('KITCHEN');
  waiter = await staff('WAITER');
});

afterAll(() => db.$disconnect());

describe('An evening at one table', () => {
  it('goes from the first order to the paid bill', async () => {
    const [first, second] = dishes as [MenuItem, MenuItem];
    const menu = await guest('get', '');
    expect(menu.body).toMatchObject({
      restaurant: 'Saffron Court',
      table: 'T1',
      orders: [],
      totalPaise: 0,
    });

    const lines: [MenuItem, number][] = [
      [first, 2],
      [second, 1],
    ];
    const id = await place(guest, orderOf(lines, { note: ' Less spicy ' }));
    const total = first.pricePaise * 2 + second.pricePaise;
    const board = await kitchen('get', '/workspaces/kitchen');
    expect(board.body.orders).toMatchObject([
      {
        id,
        table: 'T1',
        number: 1,
        status: 'NEW',
        note: 'Less spicy',
        items: [
          { name: first.name, quantity: 2 },
          { name: second.name, quantity: 1 },
        ],
      },
    ]);

    await serve(id);
    expect((await kitchen('get', '/workspaces/kitchen')).body.orders).toEqual([]);
    const again = await place(guest);
    await serve(again);
    const grandTotal = total + first.pricePaise;
    expect((await guest('get', '')).body).toMatchObject({
      orders: [
        { number: 1, status: 'SERVED' },
        { number: 2, status: 'SERVED' },
      ],
      totalPaise: grandTotal,
    });

    const { bill } = await tableT1();
    expect(bill.totalPaise).toBe(grandTotal);
    expect((await pay(bill.id, grandTotal)).status).toBe(204);
    expect((await tableT1()).bill).toBeNull();
    // The next guests at this table start fresh.
    expect((await guest('get', '')).body).toMatchObject({ orders: [], totalPaise: 0 });

    const admin = await staff('RESTAURANT_ADMIN');
    expect((await admin('get', '/workspaces/admin')).body).toMatchObject({
      billsToday: 1,
      salesTodayPaise: grandTotal,
    });
  });

  it('keeps old prices and names when the menu changes', async () => {
    const dish = dishes[0]!;
    await place(guest);
    await db.menuItem.update({
      where: { id: dish.id },
      data: { name: 'Renamed', pricePaise: 1 },
    });
    const { orders, totalPaise } = (await guest('get', '')).body;
    expect(orders[0].items[0]).toMatchObject({ name: dish.name });
    expect(totalPaise).toBe(dish.pricePaise);
  });

  it('counts the day from midnight in India', () => {
    const at = (time: string) => startOfDayInIndia(Date.parse(time)).toISOString();
    expect(at('2026-12-24T18:29:59Z')).toBe('2026-12-23T18:30:00.000Z');
    expect(at('2026-12-24T18:30:00Z')).toBe('2026-12-24T18:30:00.000Z');
  });
});

describe('Placing an order', () => {
  it('saves the same order once, even when it is sent many times at once', async () => {
    const order = orderOf([[dishes[0]!, 1]]);
    const answers = await Promise.all(
      Array.from({ length: 6 }, () => guest('post', '/orders').send(order)),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([
      200, 200, 200, 200, 200, 201,
    ]);
    expect(new Set(answers.map(({ body }) => body.id)).size).toBe(1);
    expect(await db.order.count()).toBe(1);
    expect(await db.orderItem.count()).toBe(1);
  });

  it('puts different orders sent at once on one bill, numbered in turn', async () => {
    await Promise.all(Array.from({ length: 5 }, () => place(guest)));
    expect(await db.bill.count()).toBe(1);
    const orders = await db.order.findMany({ orderBy: { number: 'asc' } });
    expect(orders.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5]);
  });

  it('is refused when it is not a real order', async () => {
    const good = orderOf([[dishes[0]!, 1]]);
    const line = good.items[0]!;
    for (const part of [
      { items: [] },
      { items: [{ ...line, quantity: 0 }] },
      { items: [{ ...line, quantity: 21 }] },
      { items: [{ ...line, quantity: 1.5 }] },
      { items: [line, line] },
      { items: [{ ...line, pricePaise: 1 }] },
      { clientKey: 'x' },
      { note: 'x'.repeat(201) },
    ]) {
      const { status } = await guest('post', '/orders').send({ ...good, ...part });
      expect(status, JSON.stringify(part)).toBe(400);
    }
    expect(await db.bill.count()).toBe(0);
  });

  it('is refused when a dish is sold out, gone, priced differently or not ours', async () => {
    const [soldOut, gone, normal] = dishes as [MenuItem, MenuItem, MenuItem];
    await db.menuItem.update({ where: { id: soldOut.id }, data: { isAvailable: false } });
    await db.menuItem.delete({ where: { id: gone.id } });
    const foreign = (await dishesOf('coastal-leaf'))[0]!;

    const send = (order: object) => guest('post', '/orders').send(order);
    const answer = await send(
      orderOf([
        [normal, 1],
        [soldOut, 1],
      ]),
    );
    expect(answer.status).toBe(409);
    expect(answer.body.error.message).toContain(`${soldOut.name} has just sold out`);
    expect((await send(orderOf([[gone, 1]]))).status).toBe(409);
    expect((await send(orderOf([[foreign, 1]]))).status).toBe(409);
    expect((await send(orderOf([[normal, 1]], { totalPaise: 1 }))).status).toBe(409);
    expect(await everything()).toEqual([[], [], []]);
  });

  it('is limited per table', async () => {
    for (let count = 0; count < 20; count++) await guest('post', '/orders').send({});
    const order = orderOf([[dishes[0]!, 1]]);
    expect((await guest('post', '/orders').send(order)).status).toBe(429);
    await place(await guestAt('T2'));
  });
});

describe('Moving an order on', () => {
  it('follows the steps, once each', async () => {
    const id = await place(guest);
    expect((await setStatus(kitchen, 'kitchen', id, 'READY')).status).toBe(409);
    expect((await setStatus(waiter, 'waiter', id, 'SERVED')).status).toBe(409);
    await serve(id);
    // Pressing twice is harmless, going back is not possible.
    expect((await setStatus(waiter, 'waiter', id, 'SERVED')).status).toBe(204);
    expect((await setStatus(kitchen, 'kitchen', id, 'PREPARING')).status).toBe(409);
    expect((await setStatus(waiter, 'waiter', id, 'CANCELLED')).status).toBe(409);
  });

  it('lets only one of two different presses win', async () => {
    const id = await place(guest);
    await setStatus(kitchen, 'kitchen', id, 'PREPARING');
    await setStatus(kitchen, 'kitchen', id, 'READY');
    const answers = await Promise.all([
      setStatus(waiter, 'waiter', id, 'SERVED'),
      setStatus(waiter, 'waiter', id, 'CANCELLED'),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  });
});

describe('Closing a bill', () => {
  it('waits until everything is served or cancelled', async () => {
    const [served, cancelled] = [await place(guest), await place(guest)];
    await serve(served);
    const { bill } = await tableT1();
    const total = dishes[0]!.pricePaise;
    expect((await pay(bill.id, total * 2)).body.error.code).toBe('ORDERS_UNFINISHED');

    await setStatus(waiter, 'waiter', cancelled, 'CANCELLED');
    expect((await pay(bill.id, total * 2)).body.error.code).toBe('TOTAL_CHANGED');
    expect((await pay(bill.id, total, null)).status).toBe(400);
    expect((await pay(bill.id, total)).status).toBe(204);
    expect((await pay(bill.id, total)).body.error.code).toBe('BILL_CLOSED');
  });

  it('needs no payment when nothing was served', async () => {
    await setStatus(waiter, 'waiter', await place(guest), 'CANCELLED');
    const { bill } = await tableT1();
    expect((await pay(bill.id, 0, null)).status).toBe(204);
  });

  it('never loses an order that arrives at the same moment', async () => {
    for (let round = 0; round < 8; round++) {
      await serve(await place(guest));
      const { bill } = await tableT1();
      const [paid, placed] = await Promise.all([
        pay(bill.id, bill.totalPaise),
        guest('post', '/orders').send(orderOf([[dishes[1]!, 1]])),
      ]);
      expect(placed.status).toBe(201);
      const order = await db.order.findUniqueOrThrow({
        where: { id: placed.body.id },
        include: { bill: true },
      });
      // Either the bill stayed open with the new order on it, or the order got a new bill.
      expect(order.bill.closedAt).toBeNull();
      expect(order.billId === bill.id).toBe(paid.status === 409);

      await setStatus(waiter, 'waiter', order.id, 'CANCELLED');
      const open = (await tableT1()).bill;
      expect((await pay(open.id, open.totalPaise)).status).toBe(204);
    }
  });

  it('keeps the bill when the table is deleted later, but not while it is open', async () => {
    await serve(await place(guest));
    const admin = await staff('RESTAURANT_ADMIN');
    const { id, bill } = await tableT1();
    expect((await admin('delete', `/tables/${id}`)).status).toBe(409);
    await pay(bill.id, bill.totalPaise);
    expect((await admin('delete', `/tables/${id}`)).status).toBe(204);
    expect(await db.bill.findUniqueOrThrow({ where: { id: bill.id } })).toMatchObject({
      tableId: null,
      tableLabel: 'T1',
      totalPaise: bill.totalPaise,
    });
  });
});

describe('Who sees and changes orders', () => {
  it("does not show one table's orders to another", async () => {
    await place(guest);
    expect((await (await guestAt('T2'))('get', '')).body.orders).toEqual([]);
  });

  it('stops working for an unknown or replaced code', async () => {
    const unknown = clientFor(app, `/api/guest/${crypto.randomUUID()}`);
    const { id } = await tableT1();
    const admin = await staff('RESTAURANT_ADMIN');
    expect((await admin('post', `/tables/${id}/new-code`)).status).toBe(204);
    for (const client of [unknown, guest, clientFor(app, '/api/guest/T1')]) {
      expect((await client('get', '')).status).toBe(404);
      expect((await client('get', '/live')).status).toBe(404);
      const order = orderOf([[dishes[0]!, 1]]);
      expect((await client('post', '/orders').send(order)).status).toBe(404);
    }
    await place(await guestAt('T1'));
  });

  it("shows guests only their own restaurant's photos", async () => {
    const own = dishes[0]!;
    const foreign = (await dishesOf('coastal-leaf'))[0]!;
    const photoOf = async ({ id, restaurantId }: MenuItem) => {
      const webp = new Uint8Array([1]);
      const data = { menuItemId: id, restaurantId, webp };
      return (await db.dishPhoto.create({ data })).id;
    };
    expect((await guest('get', `/photos/${await photoOf(own)}`)).status).toBe(200);
    expect((await guest('get', `/photos/${await photoOf(foreign)}`)).status).toBe(404);
  });

  it("answers 'not found' to another restaurant, and refuses other roles", async () => {
    const id = await place(guest);
    const { id: tableId, bill } = await tableT1();
    const before = await everything();
    const attacks: { role: Role; attempt: Attempt }[] = [
      {
        role: 'KITCHEN',
        attempt: ['patch', `/kitchen/orders/${id}`, { status: 'PREPARING' }],
      },
      {
        role: 'WAITER',
        attempt: ['patch', `/waiter/orders/${id}`, { status: 'CANCELLED' }],
      },
      {
        role: 'WAITER',
        attempt: [
          'post',
          `/waiter/bills/${bill.id}/close`,
          { totalPaise: 0, paymentMethod: null },
        ],
      },
      { role: 'RESTAURANT_ADMIN', attempt: ['post', `/tables/${tableId}/new-code`] },
    ];
    const roles: Role[] = ['KITCHEN', 'WAITER', 'RESTAURANT_ADMIN'];
    for (const { role, attempt } of attacks) {
      const [method, path, body] = attempt;
      const foreign = await staff(role, 'coastal-leaf');
      expect((await foreign(method, path).send(body)).status, path).toBe(404);
      for (const other of roles.filter((name) => name !== role)) {
        const client = await staff(other);
        expect((await client(method, path).send(body)).status, path).toBe(403);
      }
      expect((await clientFor(app, '/api')(method, path).send(body)).status).toBe(401);
    }
    expect(await everything()).toEqual(before);
    const board = await (
      await staff('KITCHEN', 'coastal-leaf')
    )('get', '/workspaces/kitchen');
    expect(board.body.orders).toEqual([]);
  });
});

describe('Calling a waiter', () => {
  const answer = (client: Client, id: string) =>
    client('post', `/waiter/tables/${id}/answer`);

  it('shows on the waiter’s page until someone answers', async () => {
    expect((await guest('get', '')).body.calledAt).toBeNull();
    expect((await guest('post', '/call')).status).toBe(204);
    const { id, calledAt } = await tableT1();
    expect(Date.now() - Date.parse(calledAt)).toBeLessThan(10_000);

    // Calling again must not hide how long the guests have waited.
    expect((await guest('post', '/call')).status).toBe(204);
    expect((await tableT1()).calledAt).toBe(calledAt);
    expect((await guest('get', '')).body.calledAt).toBe(calledAt);
    expect(await db.diningTable.count({ where: { calledAt: { not: null } } })).toBe(1);

    expect((await answer(waiter, id)).status).toBe(204);
    expect((await tableT1()).calledAt).toBeNull();
    expect((await guest('get', '')).body.calledAt).toBeNull();
  });

  it('can only be answered by a waiter of the same restaurant', async () => {
    await guest('post', '/call');
    const { id } = await tableT1();
    expect((await answer(await staff('WAITER', 'coastal-leaf'), id)).status).toBe(404);
    expect((await answer(kitchen, id)).status).toBe(403);
    expect((await answer(clientFor(app, '/api'), id)).status).toBe(401);
    expect((await tableT1()).calledAt).not.toBeNull();
  });

  it('is limited, so nobody can keep ringing', async () => {
    for (let call = 0; call < 10; call++) await guest('post', '/call');
    expect((await guest('post', '/call')).status).toBe(429);
    expect((await (await guestAt('T2'))('post', '/call')).status).toBe(204);
  });
});

describe('Popular dishes', () => {
  it('are the ones guests paid for most, at this restaurant only', async () => {
    const [first, second, third] = dishes;
    const order = orderOf([
      [first!, 5],
      [second!, 9],
      [third!, 4],
    ]);
    await serve(await place(guest, order));
    expect((await guest('get', '')).body.popular).toEqual([]);

    const { bill } = await tableT1();
    expect((await pay(bill.id, bill.totalPaise)).status).toBe(204);
    expect((await guest('get', '')).body.popular).toEqual([second!.id, first!.id]);
    const other = await guestAt('T1', 'coastal-leaf');
    expect((await other('get', '')).body.popular).toEqual([]);

    await db.menuItem.update({ where: { id: second!.id }, data: { isAvailable: false } });
    expect((await guest('get', '')).body.popular).toEqual([first!.id]);
  });
});

describe('Live pages', () => {
  /** Opens a live connection and counts the signals that arrive. */
  const listen = async (port: number, path: string, cookie = '') => {
    const stop = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      headers: { cookie },
      signal: stop.signal,
    });
    let text = '';
    const reading = (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of res.body!) text += decoder.decode(chunk);
    })().catch(() => {});
    return {
      status: res.status,
      signals: () => text.split('data: changed').length - 1,
      text: () => text,
      close: () => (stop.abort(), reading),
    };
  };

  it('are told only about changes that concern them', async () => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address() as AddressInfo;
    const code = async (label: string, slug = 'saffron-court') =>
      (await db.diningTable.findFirstOrThrow({ where: { label, restaurant: { slug } } }))
        .qrToken;
    const pages = {
      kitchen: await listen(
        port,
        '/live',
        await sessionCookie(db, 'saffron-court', 'KITCHEN'),
      ),
      sameTable: await listen(port, `/guest/${await code('T1')}/live`),
      otherTable: await listen(port, `/guest/${await code('T2')}/live`),
      otherRestaurant: await listen(
        port,
        '/live',
        await sessionCookie(db, 'coastal-leaf', 'KITCHEN'),
      ),
      visitor: await listen(port, '/live'),
    };
    const signals = () =>
      Object.fromEntries(
        Object.entries(pages).map(([name, page]) => [name, page.signals()]),
      );
    const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

    try {
      expect(pages.visitor.status).toBe(401);
      const id = await place(guest);
      await settle();
      const afterOrder = {
        kitchen: 1,
        sameTable: 1,
        otherTable: 0,
        otherRestaurant: 0,
        visitor: 0,
      };
      expect(signals()).toEqual(afterOrder);
      // The signal says that something changed, never what.
      expect(pages.kitchen.text()).not.toContain(id);

      const admin = await staff('RESTAURANT_ADMIN');
      await admin('patch', `/menu/dishes/${dishes[0]!.id}`).send({ isAvailable: false });
      await settle();
      expect(signals()).toEqual({
        ...afterOrder,
        kitchen: 2,
        sameTable: 2,
        otherTable: 1,
      });
    } finally {
      await Promise.all(Object.values(pages).map((page) => page.close()));
      server.closeAllConnections();
      server.close();
    }
  });
});

describe('Orders that staff take at the table', () => {
  const idOf = async (label: string, slug = 'saffron-court') =>
    (await db.diningTable.findFirstOrThrow({ where: { label, restaurant: { slug } } }))
      .id;

  it('join the bill the guests already have', async () => {
    await place(guest);
    const { categories } = (await waiter('get', '/order-menu')).body;
    expect(categories.length).toBeGreaterThan(0);

    const order = orderOf([[dishes[1]!, 2]], { note: 'No onion' });
    const path = `/tables/${await idOf('T1')}/orders`;
    expect((await waiter('post', path).send(order)).status).toBe(201);
    expect((await waiter('post', path).send(order)).status).toBe(200);
    const { bill } = await tableT1();
    expect(bill.orders).toMatchObject([
      { number: 1 },
      { number: 2, note: 'No onion', status: 'NEW' },
    ]);
    expect((await guest('get', '')).body.orders).toHaveLength(2);

    const admin = await staff('RESTAURANT_ADMIN');
    expect((await admin('post', path).send(orderOf([[dishes[0]!, 1]]))).status).toBe(201);
  });

  it('are refused for other roles, sold-out dishes and other restaurants', async () => {
    const path = `/tables/${await idOf('T1')}/orders`;
    const order = () => orderOf([[dishes[0]!, 1]]);
    const visitor = clientFor(app, '/api');
    expect((await visitor('post', path).send(order())).status).toBe(401);
    expect((await visitor('get', '/order-menu')).status).toBe(401);
    expect((await kitchen('post', path).send(order())).status).toBe(403);

    const other = await staff('WAITER', 'coastal-leaf');
    expect((await other('post', path).send(order())).status).toBe(404);
    const theirs = `/tables/${await idOf('T1', 'coastal-leaf')}/orders`;
    expect((await waiter('post', theirs).send(order())).status).toBe(404);
    expect((await other('post', theirs).send(order())).status).toBe(409);

    await db.menuItem.update({
      where: { id: dishes[0]!.id },
      data: { isAvailable: false },
    });
    expect((await waiter('post', path).send(order())).body.error.code).toBe('SOLD_OUT');
    expect(await db.order.count()).toBe(0);
  });
});
