import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard, signedInUser } from '../auth/guards.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId } from '../http/input.js';
import type { Live } from '../live/live.js';
import { readMenu } from '../menu/menu.js';
import type { OnlinePayments } from '../payments/online.js';
import { closeBill, moveOrder, ORDER_HELP, orderSchema, placeOrder } from './orders.js';

const kitchenSchema = z.strictObject({ status: z.enum(['PREPARING', 'READY']) });
const waiterSchema = z.strictObject({ status: z.enum(['SERVED', 'CANCELLED']) });
const paymentSchema = z.strictObject({
  totalPaise: z.int().min(0),
  paymentMethod: z.enum(['CASH', 'CARD', 'UPI']).nullable(),
});

const STATUS_HELP = 'This change is not possible.';
const noOrder = () => new HttpError(404, 'NOT_FOUND', 'This order no longer exists.');
const noBill = () => new HttpError(404, 'NOT_FOUND', 'This bill no longer exists.');

/** What the kitchen and waiters do with orders, limited to their own restaurant's data. */
export function createOrderRoutes(allow: RoleGuard, live: Live, online: OnlinePayments) {
  const router = Router();

  /** The kitchen cooks. Waiters serve, cancel and take the payment. */
  router.patch('/kitchen/orders/:id', allow('KITCHEN'), async (req, res) => {
    const id = parseId(req.params.id, noOrder());
    const { status } = parseBody(kitchenSchema, req.body, STATUS_HELP);
    const data = restaurantData(res);
    const placeId = await moveOrder(data, id, status);
    live.publish(data.restaurantId, { about: 'orders', placeId });
    res.status(204).end();
  });

  /** For guests who would rather ask than use their phone. */
  router.get('/order-menu', allow('WAITER', 'RESTAURANT_ADMIN'), async (_req, res) => {
    res.json({ categories: await readMenu(restaurantData(res)) });
  });

  router.post(
    '/tables/:id/orders',
    allow('WAITER', 'RESTAURANT_ADMIN'),
    async (req, res) => {
      const noTable = new HttpError(404, 'NOT_FOUND', 'This table no longer exists.');
      const tableId = parseId(req.params.id, noTable);
      const order = parseBody(orderSchema, req.body, ORDER_HELP);
      const data = restaurantData(res);
      const table = await data.diningTable.findUnique({
        where: { id: tableId },
        select: { id: true, label: true },
      });
      if (!table) throw noTable;
      const { id, isNew } = await placeOrder(data, { ...table, isRoom: false }, order);
      if (isNew) live.publish(data.restaurantId, { about: 'orders', placeId: tableId });
      res.status(isNew ? 201 : 200).json({ id });
    },
  );

  router.patch('/waiter/orders/:id', allow('WAITER'), async (req, res) => {
    const id = parseId(req.params.id, noOrder());
    const { status } = parseBody(waiterSchema, req.body, STATUS_HELP);
    const data = restaurantData(res);
    const placeId = await moveOrder(data, id, status);
    live.publish(data.restaurantId, { about: 'orders', placeId });
    res.status(204).end();
  });

  router.post('/waiter/tables/:id/answer', allow('WAITER'), async (req, res) => {
    const noTable = new HttpError(404, 'NOT_FOUND', 'This table no longer exists.');
    const id = parseId(req.params.id, noTable);
    const data = restaurantData(res);
    const { count } = await data.diningTable.updateMany({
      where: { id },
      data: { calledAt: null },
    });
    if (count === 0) throw noTable;
    live.publish(data.restaurantId, { about: 'orders', placeId: id });
    res.status(204).end();
  });

  router.post('/waiter/stays/:id/answer', allow('WAITER'), async (req, res) => {
    const noStay = new HttpError(404, 'NOT_FOUND', 'This stay no longer exists.');
    const id = parseId(req.params.id, noStay);
    const data = restaurantData(res);
    const { count } = await data.stay.updateMany({
      where: { id },
      data: { calledAt: null },
    });
    if (count === 0) throw noStay;
    live.publish(data.restaurantId, { about: 'orders', placeId: id });
    res.status(204).end();
  });

  router.post('/waiter/bills/:id/close', allow('WAITER'), async (req, res) => {
    const id = parseId(req.params.id, noBill());
    const payment = parseBody(paymentSchema, req.body, 'Choose how the guests paid.');
    const data = restaurantData(res);
    await online.stopFor(data, id);
    const placeId = await closeBill(data, id, {
      ...payment,
      closedBy: signedInUser(res).name,
    });
    // The guests may have opened the payment page at the very last moment.
    online
      .stopFor(data, id)
      .catch((error: unknown) => console.error('A payment page is still open', error));
    live.publish(data.restaurantId, { about: 'orders', placeId });
    res.status(204).end();
  });

  router.get(
    '/live',
    allow('KITCHEN', 'WAITER', 'RESTAURANT_ADMIN'),
    (_req, res) => void live.stream(res, restaurantData(res).restaurantId, () => true),
  );

  return router;
}
