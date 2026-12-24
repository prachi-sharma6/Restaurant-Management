import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { PaymentMethod } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId } from '../http/input.js';
import type { Live } from '../live/live.js';
import { closeBill, moveOrder } from './orders.js';

const kitchenSchema = z.strictObject({ status: z.enum(['PREPARING', 'READY']) });
const waiterSchema = z.strictObject({ status: z.enum(['SERVED', 'CANCELLED']) });
const paymentSchema = z.strictObject({
  totalPaise: z.int().min(0),
  paymentMethod: z.enum(PaymentMethod).nullable(),
});

const STATUS_HELP = 'This change is not possible.';
const noOrder = () => new HttpError(404, 'NOT_FOUND', 'This order no longer exists.');
const noBill = () => new HttpError(404, 'NOT_FOUND', 'This bill no longer exists.');

/** What the kitchen and waiters do with orders, limited to their own restaurant's data. */
export function createOrderRoutes(allow: RoleGuard, live: Live) {
  const router = Router();

  /** The kitchen cooks. Waiters serve, cancel and take the payment. */
  router.patch('/kitchen/orders/:id', allow('KITCHEN'), async (req, res) => {
    const id = parseId(req.params.id, noOrder());
    const { status } = parseBody(kitchenSchema, req.body, STATUS_HELP);
    const data = restaurantData(res);
    const tableId = await moveOrder(data, id, status);
    live.publish(data.restaurantId, { about: 'orders', tableId });
    res.status(204).end();
  });

  router.patch('/waiter/orders/:id', allow('WAITER'), async (req, res) => {
    const id = parseId(req.params.id, noOrder());
    const { status } = parseBody(waiterSchema, req.body, STATUS_HELP);
    const data = restaurantData(res);
    const tableId = await moveOrder(data, id, status);
    live.publish(data.restaurantId, { about: 'orders', tableId });
    res.status(204).end();
  });

  router.post('/waiter/bills/:id/close', allow('WAITER'), async (req, res) => {
    const id = parseId(req.params.id, noBill());
    const payment = parseBody(paymentSchema, req.body, 'Choose how the guests paid.');
    const data = restaurantData(res);
    const tableId = await closeBill(data, id, payment);
    live.publish(data.restaurantId, { about: 'orders', tableId });
    res.status(204).end();
  });

  router.get(
    '/live',
    allow('KITCHEN', 'WAITER', 'RESTAURANT_ADMIN'),
    (_req, res) => void live.stream(res, restaurantData(res).restaurantId, () => true),
  );

  return router;
}
