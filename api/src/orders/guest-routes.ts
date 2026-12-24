import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { restaurantData } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import { readMenu, sendPhoto } from '../menu/menu.js';
import { createGuestGuard, guestTable } from './guest-guard.js';
import { billTotal, orderDetails, placeOrder } from './orders.js';

const orderSchema = z.strictObject({
  clientKey: z.uuid(),
  note: text(200).default(''),
  totalPaise: z.int().min(0),
  items: z
    .array(z.strictObject({ dishId: z.uuid(), quantity: z.int().min(1).max(20) }))
    .min(1)
    .max(40)
    .refine((items) => new Set(items.map(({ dishId }) => dishId)).size === items.length),
});

const ORDER_HELP = 'Choose at least one dish, and up to 20 of each.';

/**
 * What guests can do after scanning a table's QR code: read the menu, order, and follow their
 * own orders. They have no account, so the code decides the table and restaurant.
 */
export function createGuestRoutes(db: Database, live: Live) {
  const router = Router();
  const guest = createGuestGuard(db);

  router.get('/:token', guest, async (_req, res) => {
    const data = restaurantData(res);
    const { id, label, restaurantName } = guestTable(res);
    const [categories, bill] = await Promise.all([
      readMenu(data),
      // Only the open bill, so guests never see what people before them ordered.
      data.bill.findUnique({
        where: { openTableId: id },
        select: { orders: { orderBy: { number: 'asc' }, select: orderDetails } },
      }),
    ]);
    const orders = bill?.orders ?? [];
    res.json({
      restaurant: restaurantName,
      table: label,
      categories: categories.filter(({ dishes }) => dishes.length > 0),
      orders,
      totalPaise: billTotal(orders),
    });
  });

  // Far more than a real table needs, but it stops someone flooding the kitchen.
  const orderLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => guestTable(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_ORDERS',
        'Too many orders from this table. Please ask a waiter.',
      );
    },
  });

  router.post('/:token/orders', guest, orderLimit, async (req, res) => {
    const order = parseBody(orderSchema, req.body, ORDER_HELP);
    const data = restaurantData(res);
    const table = guestTable(res);
    const { id, isNew } = await placeOrder(data, table, order);
    if (isNew) {
      live.publish(data.restaurantId, { about: 'orders', tableId: table.id });
    }
    res.status(isNew ? 201 : 200).json({ id });
  });

  router.get('/:token/photos/:id', guest, async (req, res) => {
    await sendPhoto(restaurantData(res), req.params.id, res);
  });

  router.get('/:token/live', guest, (_req, res) => {
    const table = guestTable(res);
    live.stream(
      res,
      restaurantData(res).restaurantId,
      ({ about, tableId }) => about === 'menu' || tableId === table.id,
    );
  });

  return router;
}
