import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { DiningTable, MenuItem } from '../generated/prisma/client.js';
import { createRazorpay, type LinkStatus, type PaymentProvider } from './razorpay.js';

const db = createTestDatabase();
let visitor: Client;
let waiter: Client;
let dish: MenuItem;
let table: DiningTable;
let other: DiningTable;

/** Stands in for the payment service, so the tests decide when money arrives. */
let links: Map<string, { status: LinkStatus; amountPaise: number; returnUrl: string }>;
const provider: PaymentProvider = {
  async createLink({ amountPaise, returnUrl }) {
    const id = `link_${links.size + 1}`;
    links.set(id, { status: 'PENDING', amountPaise, returnUrl });
    return { id, url: `https://pay.example.com/${id}` };
  },
  statusOf: async (id) => links.get(id)!.status,
  async cancel(id) {
    if (links.get(id)!.status !== 'PENDING') throw new Error('Too late');
    links.get(id)!.status = 'CLOSED';
  },
};

const appWith = (paymentProvider?: PaymentProvider) =>
  createApp({
    db,
    secureCookies: false,
    paymentProvider,
    publicUrl: 'https://food.test',
  });

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  links = new Map();
  const app = appWith(provider);
  visitor = clientFor(app, '/api');
  waiter = clientFor(app, '/api', await sessionCookie(db, 'saffron-court', 'WAITER'));
  const restaurant = { slug: 'saffron-court' };
  dish = await db.menuItem.findFirstOrThrow({ where: { restaurant } });
  [table, other] = (await db.diningTable.findMany({
    where: { restaurant },
    orderBy: { label: 'asc' },
  })) as [DiningTable, DiningTable];
});
afterAll(() => db.$disconnect());

const order = async (status: 'NEW' | 'SERVED' = 'SERVED', at = table) => {
  const clientKey = crypto.randomUUID();
  const res = await visitor('post', `/guest/${at.qrToken}/orders`).send({
    clientKey,
    note: '',
    totalPaise: dish.pricePaise,
    items: [{ dishId: dish.id, quantity: 1 }],
  });
  expect(res.status).toBe(201);
  await db.order.updateMany({ where: { clientKey }, data: { status } });
};
const pay = (at = table) => visitor('post', `/guest/${at.qrToken}/pay`);
const paymentId = async () =>
  (await db.onlinePayment.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })).id;
const check = async (at = table) =>
  visitor('post', `/guest/${at.qrToken}/payments/${await paymentId()}/check`);
const bill = () => db.bill.findFirstOrThrow({ where: { tableId: table.id } });
const guest = async () => (await visitor('get', `/guest/${table.qrToken}`)).body;
const closeByHand = async (paymentMethod = 'CASH') =>
  waiter('post', `/waiter/bills/${(await bill()).id}/close`).send({
    totalPaise: (await db.bill.count({ where: { closedAt: null } }))
      ? (await waiter('get', '/workspaces/waiter')).body.tables.find(
          ({ id }: { id: string }) => id === table.id,
        ).bill.totalPaise
      : 0,
    paymentMethod,
  });

describe('Paying online', () => {
  it('closes the bill only after the payment service confirms it', async () => {
    await order();
    const { totalPaise } = await guest();
    const res = await pay();
    expect(res.body).toEqual({ url: 'https://pay.example.com/link_1' });
    const link = links.get('link_1')!;
    expect(link.amountPaise).toBe(totalPaise);
    expect(link.returnUrl).toBe(
      `https://food.test/t/${table.qrToken}?payment=${await paymentId()}`,
    );

    // Coming back without paying changes nothing.
    expect((await check()).body.status).toBe('PENDING');
    expect((await bill()).closedAt).toBeNull();

    link.status = 'PAID';
    const answers = await Promise.all([check(), check(), check()]);
    for (const { body } of answers) {
      expect(body).toEqual({ status: 'PAID', amountPaise: totalPaise });
    }
    expect(await bill()).toMatchObject({
      paymentMethod: 'ONLINE',
      closedBy: 'Paid online',
      totalPaise,
      number: 1,
    });
    expect((await guest()).orders).toEqual([]);
  });

  it('gives everyone at the table the same link', async () => {
    await order();
    const answers = await Promise.all([pay(), pay(), pay()]);
    for (const { status } of answers) expect(status).toBe(200);
    expect(new Set(answers.map(({ body }) => body.url)).size).toBe(1);
    const open = [...links.values()].filter(({ status }) => status === 'PENDING');
    expect(open).toHaveLength(1);
    expect(await db.onlinePayment.count({ where: { status: 'PENDING' } })).toBe(1);
  });

  it('waits until everything is served, and needs something to pay', async () => {
    expect((await pay()).body.error.code).toBe('NO_BILL');
    await order('NEW');
    expect((await pay()).body.error.code).toBe('ORDERS_UNFINISHED');
    expect(links.size).toBe(0);
  });

  it('keeps the bill open when guests order more before paying', async () => {
    await order();
    await pay();
    await order();
    links.get('link_1')!.status = 'PAID';
    await check();
    expect((await bill()).closedAt).toBeNull();
    const { totalPaise, paidOnlinePaise } = await guest();
    expect(paidOnlinePaise).toBe(links.get('link_1')!.amountPaise);

    // The next link asks only for the rest.
    await pay();
    expect(links.get('link_2')!.amountPaise).toBe(totalPaise - paidOnlinePaise);
    links.get('link_2')!.status = 'PAID';
    await check();
    expect(await bill()).toMatchObject({ paymentMethod: 'ONLINE', totalPaise });
  });

  it('stops an old link when the total changes', async () => {
    await order();
    await pay();
    await order();
    expect((await pay()).body.url).toBe('https://pay.example.com/link_2');
    expect(links.get('link_1')!.status).toBe('CLOSED');
  });

  it('never lets a waiter take money that has just arrived', async () => {
    await order();
    await pay();
    links.get('link_1')!.status = 'PAID';
    const res = await closeByHand();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('JUST_PAID');
    expect((await bill()).paymentMethod).toBe('ONLINE');
  });

  it('ends the link when a waiter takes cash', async () => {
    await order();
    await pay();
    expect((await closeByHand()).status).toBe(204);
    expect(links.get('link_1')!.status).toBe('CLOSED');
    expect((await bill()).paymentMethod).toBe('CASH');
  });

  it('says so when the payment service is down, and never blocks cash for long', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await order();
    await pay();
    const status = vi.spyOn(provider, 'statusOf').mockRejectedValue(new Error('down'));
    const res = await closeByHand();
    expect(res.status).toBe(503);
    expect(res.body.error.message).toContain('can’t check');
    expect((await pay()).status).toBe(503);

    await db.onlinePayment.updateMany({ data: { expiresAt: new Date(0) } });
    expect((await closeByHand()).status).toBe(204);
    status.mockRestore();
    log.mockRestore();
  });

  it('does not let a waiter claim an online payment', async () => {
    await order();
    expect((await closeByHand('ONLINE')).status).toBe(400);
    expect((await bill()).closedAt).toBeNull();
  });

  it('shows a payment only at its own table', async () => {
    await order();
    await pay();
    expect((await check(other)).status).toBe(404);
  });

  it('is off without keys', async () => {
    await order();
    const plain = clientFor(appWith(), '/api');
    expect((await plain('get', `/guest/${table.qrToken}`)).body.canPayOnline).toBe(false);
    const res = await plain('post', `/guest/${table.qrToken}/pay`);
    expect(res.body.error.code).toBe('NO_ONLINE_PAYMENT');
  });
});

describe('Talking to Razorpay', () => {
  const answer = (more: object) =>
    vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({
        id: 'plink_1',
        short_url: 'https://rzp.io/i/x',
        status: 'created',
        amount: 5000,
        amount_paid: 0,
        ...more,
      }),
    );

  it('asks for a link and understands every status', async () => {
    const razorpay = createRazorpay('rzp_test_1', 'secret');
    const fetch = answer({});
    vi.stubGlobal('fetch', fetch);
    const link = await razorpay.createLink({
      reference: 'r',
      amountPaise: 5000,
      description: 'T1',
      returnUrl: 'https://food.test/t/1',
      expiresAt: new Date(1_800_000_000_000),
    });
    expect(link).toEqual({ id: 'plink_1', url: 'https://rzp.io/i/x' });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.razorpay.com/v1/payment_links');
    expect(JSON.parse(String(init.body))).toMatchObject({
      amount: 5000,
      currency: 'INR',
      expire_by: 1_800_000_000,
    });

    for (const [more, status] of [
      [{}, 'PENDING'],
      [{ status: 'paid', amount_paid: 5000 }, 'PAID'],
      // A payment that is too small never counts.
      [{ status: 'paid', amount_paid: 100 }, 'PENDING'],
      [{ status: 'expired' }, 'CLOSED'],
      [{ status: 'cancelled' }, 'CLOSED'],
    ] as const) {
      vi.stubGlobal('fetch', answer(more));
      expect(await razorpay.statusOf('plink_1')).toBe(status);
    }
    vi.unstubAllGlobals();
  });
});
