import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard, signedInUser } from '../auth/guards.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import { billSubtotal, lockBillToChange } from '../orders/orders.js';
import { dateInIndia } from '../reservations/times.js';
import { billAmounts } from './amounts.js';
import { numberOf } from './numbers.js';
import { readSettings, settingsSchema } from './settings.js';

const discountSchema = z
  .strictObject({ percent: z.int().min(0).max(100), reason: text(100).default('') })
  .refine(({ percent, reason }) => percent === 0 || reason !== '');
const daySchema = z.object({ date: z.iso.date().optional() });

const noBill = () => new HttpError(404, 'NOT_FOUND', 'This bill no longer exists.');

const amounts = {
  subtotalPaise: true,
  discountPercent: true,
  discountPaise: true,
  gstPercent: true,
  cgstPaise: true,
  sgstPaise: true,
  roundOffPaise: true,
  totalPaise: true,
} as const;

/** The same dish at the same price is one line on a receipt, whoever ordered it and when. */
function receiptLines(items: { name: string; pricePaise: number; quantity: number }[]) {
  const lines = new Map<string, (typeof items)[number]>();
  for (const { name, pricePaise, quantity } of items) {
    const key = `${pricePaise} ${name}`;
    const line = lines.get(key);
    if (line) line.quantity += quantity;
    else lines.set(key, { name, pricePaise, quantity });
  }
  return [...lines.values()];
}

/** GST settings, discounts and receipts, limited to the restaurant's own data. */
export function createBillingRoutes(allow: RoleGuard, live: Live) {
  const router = Router();

  /** Every open bill, and the bills paid on one day. */
  router.get('/billing', allow('RESTAURANT_ADMIN'), async (req, res) => {
    const { date = dateInIndia() } = parseBody(daySchema, req.query, 'Choose a date.');
    const data = restaurantData(res);
    const [settings, open, paid] = await Promise.all([
      readSettings(data),
      data.bill.findMany({
        where: { closedAt: null },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          tableLabel: true,
          discountPercent: true,
          discountReason: true,
          orders: {
            select: {
              status: true,
              items: { select: { pricePaise: true, quantity: true } },
            },
          },
        },
      }),
      data.bill.findMany({
        where: { businessDate: new Date(date), subtotalPaise: { gt: 0 } },
        orderBy: { closedAt: 'desc' },
        select: {
          id: true,
          financialYear: true,
          number: true,
          tableLabel: true,
          closedAt: true,
          paymentMethod: true,
          totalPaise: true,
          discountPercent: true,
        },
      }),
    ]);
    res.json({
      date,
      today: dateInIndia(),
      settings,
      open: open.map(({ orders, ...bill }) => ({
        ...bill,
        ...billAmounts(billSubtotal(orders), bill.discountPercent, settings.gstPercent),
      })),
      paid: paid.map(({ financialYear, number, ...bill }) => ({
        ...bill,
        number: numberOf({ financialYear, number }),
      })),
    });
  });

  router.put('/billing/settings', allow('RESTAURANT_ADMIN'), async (req, res) => {
    const input = settingsSchema.safeParse(req.body);
    if (!input.success) {
      const rule = input.error.issues.find(({ code }) => code === 'custom')?.message;
      throw new HttpError(
        400,
        'BAD_REQUEST',
        rule?.includes('GSTIN') ? rule : 'Check the settings and try again.',
      );
    }
    const data = restaurantData(res);
    const { restaurantId } = data;
    // Two steps that cannot collide when two admins save for the first time together.
    await data.billingSettings.createMany({
      data: [{ restaurantId }],
      skipDuplicates: true,
    });
    await data.billingSettings.updateMany({ data: input.data });
    // Guests see the tax beside the prices, so their pages must load again too.
    live.publish(restaurantId, { about: 'menu' });
    res.status(204).end();
  });

  router.put(
    '/bills/:id/discount',
    allow('WAITER', 'RESTAURANT_ADMIN'),
    async (req, res) => {
      const id = parseId(req.params.id, noBill());
      const { percent, reason } = parseBody(
        discountSchema,
        req.body,
        'Enter a discount of 1 to 100 percent and the reason for it.',
      );
      const { name, role } = signedInUser(res);
      const data = restaurantData(res);
      const placeId = await data.transaction(async (tx) => {
        await lockBillToChange(tx, id);
        const { waiterDiscountPercent } = await readSettings(tx);
        if (role === 'WAITER' && percent > waiterDiscountPercent) {
          throw new HttpError(
            403,
            'DISCOUNT_TOO_HIGH',
            `Waiters can take off up to ${waiterDiscountPercent}%. Ask an admin for more.`,
          );
        }
        const bill = await tx.bill.update({
          where: { id },
          data: {
            discountPercent: percent,
            discountReason: percent ? reason : '',
            discountBy: percent ? name : '',
          },
        });
        return bill.tableId ?? bill.stayId;
      });
      live.publish(data.restaurantId, { about: 'orders', placeId });
      res.status(204).end();
    },
  );

  /** A paid bill, ready to print. Nothing on it changes after the payment. */
  router.get('/bills/:id', allow('WAITER', 'RESTAURANT_ADMIN'), async (req, res) => {
    const id = parseId(req.params.id, noBill());
    const bill = await restaurantData(res).bill.findUnique({
      where: { id, closedAt: { not: null }, subtotalPaise: { gt: 0 } },
      select: {
        ...amounts,
        id: true,
        financialYear: true,
        number: true,
        tableLabel: true,
        closedAt: true,
        paymentMethod: true,
        sellerName: true,
        sellerAddress: true,
        sellerGstin: true,
        closedBy: true,
        orders: {
          where: { status: 'SERVED' },
          orderBy: { number: 'asc' },
          select: {
            items: {
              orderBy: { id: 'asc' },
              select: { name: true, pricePaise: true, quantity: true },
            },
          },
        },
      },
    });
    if (!bill) {
      throw new HttpError(404, 'NOT_FOUND', 'There is no paid bill at this address.');
    }
    const { orders, financialYear, number, ...rest } = bill;
    res.json({
      ...rest,
      number: numberOf({ financialYear, number }),
      items: receiptLines(orders.flatMap(({ items }) => items)),
    });
  });

  return router;
}
