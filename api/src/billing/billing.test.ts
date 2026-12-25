import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role } from '../generated/prisma/client.js';
import { dateInIndia } from '../reservations/times.js';
import { billAmounts } from './amounts.js';
import { isGstin } from './gstin.js';
import { billNumber, financialYearOf } from './numbers.js';

const db = createTestDatabase();
let app: ReturnType<typeof createApp>;
let waiter: Client;
let admin: Client;
const staff = async (role: Role, slug = 'saffron-court') =>
  clientFor(app, '/api', await sessionCookie(db, slug, role));
const restaurantIdOf = async (slug: string) =>
  (await db.restaurant.findUniqueOrThrow({ where: { slug } })).id;

/** A bill with everything served, as it is just before the guests ask for it. */
async function servedBill(
  label: string,
  lines: [name: string, pricePaise: number, quantity: number][],
  slug = 'saffron-court',
) {
  const restaurantId = await restaurantIdOf(slug);
  const table = await db.diningTable.findFirstOrThrow({ where: { label, restaurantId } });
  const { id } = await db.bill.create({
    data: { restaurantId, tableId: table.id, openTableId: table.id, tableLabel: label },
  });
  // One order for each line, so receipts have to bring the same dish together.
  for (const [index, [name, pricePaise, quantity]] of lines.entries()) {
    const order = await db.order.create({
      data: {
        restaurantId,
        billId: id,
        number: index + 1,
        clientKey: crypto.randomUUID(),
        status: 'SERVED',
      },
    });
    await db.orderItem.create({
      data: { restaurantId, orderId: order.id, name, diet: 'VEG', pricePaise, quantity },
    });
  }
  return id;
}
const discount = (client: Client, id: string, percent: number, reason = 'Late food') =>
  client('put', `/bills/${id}/discount`).send({ percent, reason });
const pay = (id: string, totalPaise: number, paymentMethod: string | null = 'UPI') =>
  waiter('post', `/waiter/bills/${id}/close`).send({ totalPaise, paymentMethod });
const receipt = async (id: string, client = waiter) =>
  (await client('get', `/bills/${id}`)).body;
const settings = {
  businessName: '',
  address: '',
  gstin: '',
  gstPercent: 0,
  waiterDiscountPercent: 10,
};
const year = financialYearOf(dateInIndia());

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  waiter = await staff('WAITER');
  admin = await staff('RESTAURANT_ADMIN');
});

afterAll(() => db.$disconnect());

describe('Working out a bill', () => {
  it('takes the discount off before tax, and rounds to whole rupees', () => {
    // 1,000 less 10% is 900. 2.5% of that is 22.50, twice, so 945 in all.
    expect(billAmounts(1_000_00, 10, 5)).toEqual({
      subtotalPaise: 1_000_00,
      discountPercent: 10,
      discountPaise: 100_00,
      gstPercent: 5,
      cgstPaise: 22_50,
      sgstPaise: 22_50,
      roundOffPaise: 0,
      totalPaise: 945_00,
    });
    // 249 and 5% is 261.46, with each half rounded to 6.23.
    expect(billAmounts(249_00, 0, 5)).toMatchObject({
      cgstPaise: 6_23,
      sgstPaise: 6_23,
      roundOffPaise: -46,
      totalPaise: 261_00,
    });
    expect(billAmounts(500_00, 100, 18)).toMatchObject({ totalPaise: 0, cgstPaise: 0 });
  });

  it('always adds up, whatever the amounts', () => {
    for (let subtotal = 0; subtotal < 2_000_00; subtotal += 77) {
      for (const percent of [0, 7, 33, 100]) {
        for (const gst of [0, 5, 18]) {
          const bill = billAmounts(subtotal, percent, gst);
          const taxable = subtotal - bill.discountPaise;
          const sum = taxable + bill.cgstPaise + bill.sgstPaise + bill.roundOffPaise;
          expect(sum).toBe(bill.totalPaise);
          expect(bill.totalPaise % 100).toBe(0);
          expect(Math.abs(bill.roundOffPaise)).toBeLessThanOrEqual(50);
          expect(Math.abs((taxable * gst) / 200 - bill.cgstPaise)).toBeLessThanOrEqual(
            0.5,
          );
        }
      }
    }
  });

  it('starts the financial year in April', () => {
    expect(financialYearOf('2027-03-31')).toBe(2026);
    expect(financialYearOf('2027-04-01')).toBe(2027);
    expect(billNumber(2026, 42)).toBe('2026-27/0042');
    expect(billNumber(2099, 1)).toBe('2099-00/0001');
    // GST allows no more than 16 characters.
    expect(billNumber(2026, 99_999_999)).toHaveLength(16);
  });

  it('notices a mistyped GSTIN', () => {
    expect(isGstin('27AAPFU0939F1ZV')).toBe(true);
    for (const wrong of [
      '27AAPFU0939F1ZW',
      '27AAPFU0993F1ZV',
      '99AAPFU0939F1ZV',
      '27AAPFU0939F1Z',
      '',
    ]) {
      expect(isGstin(wrong), wrong).toBe(false);
    }
  });
});

describe('A paid bill', () => {
  it('has the tax, the discount and a receipt that never changes', async () => {
    const id = await servedBill('T1', [
      ['Naan', 60_00, 2],
      ['Dal', 280_00, 1],
      ['Naan', 60_00, 1],
    ]);
    expect((await discount(waiter, id, 10)).status).toBe(204);
    // 460 less 46 is 414, and 10.35 twice makes 434.70.
    const open = (await waiter('get', '/workspaces/waiter')).body.tables.find(
      ({ label }: { label: string }) => label === 'T1',
    ).bill;
    expect(open).toMatchObject({ cgstPaise: 10_35, totalPaise: 435_00 });
    expect((await pay(id, 460_00)).body.error.code).toBe('TOTAL_CHANGED');
    expect((await pay(id, 435_00)).status).toBe(204);

    const paid = await receipt(id);
    expect(paid).toMatchObject({
      number: billNumber(year, 1),
      tableLabel: 'T1',
      sellerName: 'Saffron Court',
      sellerGstin: '08AAAAA0000A1Z2',
      items: [
        { name: 'Naan', pricePaise: 60_00, quantity: 3 },
        { name: 'Dal', pricePaise: 280_00, quantity: 1 },
      ],
      subtotalPaise: 460_00,
      discountPercent: 10,
      discountPaise: 46_00,
      gstPercent: 5,
      cgstPaise: 10_35,
      sgstPaise: 10_35,
      roundOffPaise: 30,
      totalPaise: 435_00,
      paymentMethod: 'UPI',
    });

    const changed = { ...settings, businessName: 'New Name' };
    expect((await admin('put', '/billing/settings').send(changed)).status).toBe(204);
    expect((await discount(admin, id, 50)).body.error.code).toBe('BILL_CLOSED');
    expect(await receipt(id, admin)).toEqual(paid);
  });

  it('is numbered without gaps when tables pay at the same moment', async () => {
    const ids = await Promise.all(
      ['T1', 'T2', 'T3', 'T4'].map((label) => servedBill(label, [['Tea', 100_00, 1]])),
    );
    // Wrong totals are refused and must not use up numbers.
    const answers = await Promise.all(
      ids.flatMap((id) => [pay(id, 1), pay(id, 105_00), pay(id, 105_00)]),
    );
    expect(answers.filter(({ status }) => status === 204)).toHaveLength(4);
    const bills = await db.bill.findMany({ orderBy: { closedAt: 'asc' } });
    expect(bills.map(({ number }) => number).sort()).toEqual([1, 2, 3, 4]);

    const other = await servedBill('T1', [['Tea', 100_00, 1]], 'coastal-leaf');
    const otherWaiter = await staff('WAITER', 'coastal-leaf');
    const payment = { totalPaise: 105_00, paymentMethod: 'CASH' };
    await otherWaiter('post', `/waiter/bills/${other}/close`).send(payment);
    expect((await receipt(other, otherWaiter)).number).toBe(billNumber(year, 1));
  });

  it('gives its number back when saving fails at the last step', async () => {
    // More money than the column can hold, so the database refuses after the number is taken.
    const broken = await servedBill('T1', [['Gold', 2_000_000_000, 2]]);
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    expect((await pay(broken, 4_200_000_000)).status).toBe(500);
    logged.mockRestore();
    const next = await servedBill('T2', [['Tea', 100_00, 1]]);
    expect((await pay(next, 105_00)).status).toBe(204);
    expect((await receipt(next)).number).toBe(billNumber(year, 1));
  });

  it('uses no number when everything was cancelled, but does when it was free', async () => {
    const cancelled = await servedBill('T1', [['Tea', 100_00, 1]]);
    await db.order.updateMany({ data: { status: 'CANCELLED' } });
    expect((await pay(cancelled, 0, null)).status).toBe(204);
    expect((await waiter('get', `/bills/${cancelled}`)).status).toBe(404);

    const free = await servedBill('T1', [['Tea', 100_00, 1]]);
    expect((await discount(admin, free, 100)).status).toBe(204);
    expect((await pay(free, 0, null)).status).toBe(204);
    expect(await receipt(free)).toMatchObject({
      number: billNumber(year, 1),
      totalPaise: 0,
      paymentMethod: null,
    });
  });

  it('is refused by the database itself when it does not add up', async () => {
    const id = await servedBill('T1', [['Tea', 100_00, 1]]);
    await pay(id, 105_00);
    const change = (data: object) => db.bill.update({ where: { id }, data });
    await expect(change({ totalPaise: 1_00 })).rejects.toThrow(/bills_add_up/);
    await expect(change({ cgstPaise: 0 })).rejects.toThrow(/bills_add_up/);
    await expect(change({ number: null })).rejects.toThrow(/number_only_when_closed/);
  });
});

describe('Discounts', () => {
  it('are limited for waiters, and need a reason', async () => {
    const id = await servedBill('T1', [['Tea', 100_00, 1]]);
    const refused = await discount(waiter, id, 11);
    expect(refused.status).toBe(403);
    expect(refused.body.error.message).toContain('up to 10%');
    for (const body of [
      { percent: 5 },
      { percent: 5, reason: '  ' },
      { percent: 101, reason: 'x' },
      { percent: -1, reason: 'x' },
      { percent: 2.5, reason: 'x' },
    ]) {
      const { status } = await admin('put', `/bills/${id}/discount`).send(body);
      expect(status, JSON.stringify(body)).toBe(400);
    }
    expect((await discount(admin, id, 40, 'Birthday')).status).toBe(204);
    expect(await db.bill.findUniqueOrThrow({ where: { id } })).toMatchObject({
      discountPercent: 40,
      discountReason: 'Birthday',
    });
    expect((await discount(waiter, id, 0, '')).status).toBe(204);
    expect(await db.bill.findUniqueOrThrow({ where: { id } })).toMatchObject({
      discountPercent: 0,
      discountReason: '',
      discountBy: '',
    });
  });

  it('never change a bill while it is being paid', async () => {
    for (let round = 0; round < 6; round++) {
      const id = await servedBill('T1', [['Tea', 100_00, 1]]);
      const [paid, changed] = await Promise.all([
        pay(id, 105_00),
        discount(admin, id, 20),
      ]);
      expect([paid.status, changed.status].sort()).toEqual([204, 409]);
      if (paid.status === 409) expect((await pay(id, 84_00)).status).toBe(204);
    }
  });
});

describe('Settings', () => {
  it('charge GST only with a correct GSTIN', async () => {
    const save = (part: object) =>
      admin('put', '/billing/settings').send({ ...settings, ...part });
    expect((await save({ gstPercent: 5 })).body.error.message).toContain('GSTIN');
    expect((await save({ gstin: '27AAPFU0939F1ZX' })).body.error.message).toContain(
      'typing mistake',
    );
    expect((await save({ gstPercent: 12, gstin: '27AAPFU0939F1ZV' })).status).toBe(400);
    expect((await save({ restaurantId: crypto.randomUUID() })).status).toBe(400);
    expect((await save({ gstPercent: 18, gstin: '27aapfu0939f1zv' })).status).toBe(204);

    const { settings: saved } = (await admin('get', '/billing')).body;
    expect(saved).toMatchObject({ gstPercent: 18, gstin: '27AAPFU0939F1ZV' });
    const other = await staff('RESTAURANT_ADMIN', 'coastal-leaf');
    expect((await other('get', '/billing')).body.settings.gstin).toBe('32AAAAA0000A1ZB');
  });

  it('can be saved for the first time by two people at once', async () => {
    await db.billingSettings.deleteMany();
    const answers = await Promise.all(
      Array.from({ length: 4 }, () => admin('put', '/billing/settings').send(settings)),
    );
    expect(answers.map(({ status }) => status)).toEqual([204, 204, 204, 204]);
    expect(await db.billingSettings.count()).toBe(1);
  });
});

describe('Reports', () => {
  const day = dateInIndia();
  const sales = (from: string, to: string, client = admin) =>
    client('get', `/reports/sales?from=${from}&to=${to}`);
  const csv = (client = admin) =>
    client('get', `/reports/bills.csv?from=${day}&to=${day}`);

  it('add up the paid bills, and nothing else', async () => {
    const first = await servedBill('T1', [
      ['Tea', 100_00, 2],
      ['Dal', 200_00, 1],
    ]);
    await discount(admin, first, 50);
    await pay(first, 210_00);
    const second = await servedBill('T1', [['Tea', 120_00, 3]]);
    await pay(second, 378_00, 'CASH');
    await servedBill('T1', [['Open', 999_00, 1]]);
    const foreign = await servedBill('T1', [['Foreign', 100_00, 1]], 'coastal-leaf');
    const otherWaiter = await staff('WAITER', 'coastal-leaf');
    const payment = { totalPaise: 105_00, paymentMethod: 'CASH' };
    await otherWaiter('post', `/waiter/bills/${foreign}/close`).send(payment);

    expect((await sales(day, day)).body).toEqual({
      from: day,
      to: day,
      totals: {
        bills: 2,
        subtotalPaise: 760_00,
        discountPaise: 200_00,
        cgstPaise: 14_00,
        sgstPaise: 14_00,
        roundOffPaise: 0,
        totalPaise: 588_00,
      },
      days: [{ date: day, bills: 2, totalPaise: 588_00 }],
      payments: [
        { method: 'CASH', bills: 1, totalPaise: 378_00 },
        { method: 'UPI', bills: 1, totalPaise: 210_00 },
      ],
      dishes: [
        { name: 'Tea', quantity: 5, salesPaise: 560_00 },
        { name: 'Dal', quantity: 1, salesPaise: 200_00 },
      ],
    });
    expect((await sales('2020-01-01', '2020-01-31')).body).toMatchObject({
      totals: { bills: 0, totalPaise: 0 },
      days: [],
      dishes: [],
    });
  });

  it('refuse days that make no sense', async () => {
    for (const [from, to] of [
      ['2026-02-02', '2026-02-01'],
      ['2025-01-01', '2026-01-02'],
      ['2026-02-30', '2026-03-01'],
      ['', ''],
    ] as const) {
      expect((await sales(from, to)).status, `${from} ${to}`).toBe(400);
    }
    expect((await sales('2025-01-01', '2026-01-01')).status).toBe(200);
  });

  it('give Excel one safe line per bill, even for many bills', async () => {
    const id = await servedBill('T1', [['Tea', 249_00, 1]]);
    await discount(admin, id, 10, '=HYPERLINK("http://bad.example")');
    await pay(id, 235_00);
    const one = await db.bill.findUniqueOrThrow({ where: { id } });
    // More than one batch, with many bills at exactly the same time.
    await db.bill.createMany({
      data: Array.from({ length: 2100 }, (_, index) => ({
        ...one,
        id: crypto.randomUUID(),
        number: index + 2,
        discountReason: '',
      })),
    });
    const { text, headers } = await csv();
    expect(headers['content-type']).toContain('text/csv');
    expect(headers['content-disposition']).toContain(`bills-${day}-to-${day}.csv`);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    const lines = text.trimEnd().split('\r\n').slice(1);
    expect(lines).toHaveLength(2101);
    expect(new Set(lines.map((line) => line.split(',')[0])).size).toBe(2101);
    const line = lines.find((text) => text.includes('HYPERLINK'))!;
    expect(line).toContain(`"'=HYPERLINK(""http://bad.example"")"`);
    expect(line).toContain('249.00,10,24.90,224.10,5,5.60,5.60,-0.30,235.00,UPI');
  });
});

describe('Who sees and changes bills', () => {
  it("answers 'not found' to another restaurant, and refuses other roles", async () => {
    const paid = await servedBill('T1', [['Tea', 100_00, 1]]);
    await pay(paid, 105_00);
    const open = await servedBill('T1', [['Tea', 100_00, 1]]);
    const before = JSON.stringify([
      await db.bill.findMany(),
      await db.billingSettings.findMany({ orderBy: { gstin: 'asc' } }),
    ]);

    for (const role of ['WAITER', 'RESTAURANT_ADMIN'] as const) {
      const other = await staff(role, 'coastal-leaf');
      expect((await other('get', `/bills/${paid}`)).status).toBe(404);
      expect((await discount(other, open, 5)).status).toBe(404);
      expect((await discount(other, paid, 5)).status).toBe(404);
    }
    const otherAdmin = await staff('RESTAURANT_ADMIN', 'coastal-leaf');
    const { body } = await otherAdmin('get', '/billing');
    expect([body.open, body.paid]).toEqual([[], []]);
    const range = `from=${dateInIndia()}&to=${dateInIndia()}`;
    const { text } = await otherAdmin('get', `/reports/bills.csv?${range}`);
    expect(text.trimEnd().split('\r\n')).toHaveLength(1);

    const kitchen = await staff('KITCHEN');
    const visitor = clientFor(app, '/api');
    for (const [client, status] of [
      [kitchen, 403],
      [visitor, 401],
    ] as const) {
      expect((await client('get', `/bills/${paid}`)).status).toBe(status);
      expect((await discount(client, open, 5)).status).toBe(status);
    }
    for (const [client, status] of [
      [waiter, 403],
      [kitchen, 403],
      [visitor, 401],
    ] as const) {
      expect((await client('get', '/billing')).status).toBe(status);
      const saved = await client('put', '/billing/settings').send(settings);
      expect(saved.status).toBe(status);
      for (const report of ['sales', 'bills.csv']) {
        expect((await client('get', `/reports/${report}?${range}`)).status).toBe(status);
      }
    }
    // An open bill has no receipt yet.
    expect((await waiter('get', `/bills/${open}`)).status).toBe(404);
    expect(
      JSON.stringify([
        await db.bill.findMany(),
        await db.billingSettings.findMany({ orderBy: { gstin: 'asc' } }),
      ]),
    ).toBe(before);
  });
});
