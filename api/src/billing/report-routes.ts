import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import type { Prisma } from '../generated/prisma/client.js';
import { parseBody } from '../http/input.js';
import { DAY_MS } from '../reservations/times.js';
import { billRows } from './csv.js';

const MAX_DAYS = 366;
const TOP_DISHES = 10;

const rangeSchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .transform(({ from, to }) => ({ from: new Date(from), to: new Date(to) }))
  .refine(({ from, to }) => {
    const days = (to.getTime() - from.getTime()) / DAY_MS + 1;
    return days >= 1 && days <= MAX_DAYS;
  });
const readRange = (query: unknown) =>
  parseBody(rangeSchema, query, 'Choose a first and last day, up to one year apart.');

/** Paid bills with something served. The database keeps the day in India on each one. */
const salesIn = ({ from, to }: { from: Date; to: Date }) =>
  ({
    businessDate: { gte: from, lte: to },
    subtotalPaise: { gt: 0 },
  }) satisfies Prisma.BillWhereInput;

const toText = (date: Date) => date.toISOString().slice(0, 10);

/** Sales for restaurant admins, added up by the database from bills that can't change. */
export function createReportRoutes(allow: RoleGuard) {
  const router = Router();

  router.get('/sales', allow('RESTAURANT_ADMIN'), async (req, res) => {
    const range = readRange(req.query);
    const where = salesIn(range);
    const data = restaurantData(res);
    const [totals, days, payments, dishes] = await Promise.all([
      data.bill.aggregate({
        where,
        _count: true,
        _sum: {
          subtotalPaise: true,
          discountPaise: true,
          cgstPaise: true,
          sgstPaise: true,
          roundOffPaise: true,
          totalPaise: true,
        },
      }),
      data.bill.groupBy({
        by: ['businessDate'],
        where,
        _count: true,
        _sum: { totalPaise: true },
        orderBy: { businessDate: 'asc' },
      }),
      data.bill.groupBy({
        by: ['paymentMethod'],
        where: { ...where, paymentMethod: { not: null } },
        _count: true,
        _sum: { totalPaise: true },
      }),
      data.orderItem.groupBy({
        by: ['name', 'pricePaise'],
        where: { order: { status: 'SERVED', bill: where } },
        _sum: { quantity: true },
      }),
    ]);

    // A dish keeps one line when its price changed during these days.
    const byName = new Map<string, { quantity: number; salesPaise: number }>();
    for (const { name, pricePaise, _sum } of dishes) {
      const dish = byName.get(name) ?? { quantity: 0, salesPaise: 0 };
      dish.quantity += _sum.quantity ?? 0;
      dish.salesPaise += (_sum.quantity ?? 0) * pricePaise;
      byName.set(name, dish);
    }

    const sum = (key: keyof typeof totals._sum) => totals._sum[key] ?? 0;
    res.json({
      from: toText(range.from),
      to: toText(range.to),
      totals: {
        bills: totals._count,
        subtotalPaise: sum('subtotalPaise'),
        discountPaise: sum('discountPaise'),
        cgstPaise: sum('cgstPaise'),
        sgstPaise: sum('sgstPaise'),
        roundOffPaise: sum('roundOffPaise'),
        totalPaise: sum('totalPaise'),
      },
      days: days.map(({ businessDate, _count, _sum }) => ({
        date: toText(businessDate!),
        bills: _count,
        totalPaise: _sum.totalPaise ?? 0,
      })),
      payments: payments
        .map(({ paymentMethod, _count, _sum }) => ({
          method: paymentMethod!,
          bills: _count,
          totalPaise: _sum.totalPaise ?? 0,
        }))
        .sort((a, b) => b.totalPaise - a.totalPaise),
      dishes: [...byName]
        .map(([name, dish]) => ({ name, ...dish }))
        .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
        .slice(0, TOP_DISHES),
    });
  });

  /** One line per bill, for Excel or an accountant. Sent in pieces, so a full year fits. */
  router.get('/bills.csv', allow('RESTAURANT_ADMIN'), async (req, res) => {
    const range = readRange(req.query);
    const name = `bills-${toText(range.from)}-to-${toText(range.to)}.csv`;
    res.type('text/csv').attachment(name);
    const rows = Readable.from(billRows(restaurantData(res), salesIn(range)));
    await pipeline(rows, res).catch((error: NodeJS.ErrnoException) => {
      // The person closed the page before the file was complete.
      if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
    });
  });

  return router;
}
