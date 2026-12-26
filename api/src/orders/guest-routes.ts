import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Assistant } from '../assistant/assistant.js';
import { restaurantData } from '../auth/guards.js';
import { billAmounts } from '../billing/amounts.js';
import { readSettings } from '../billing/settings.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import { readMenu, readPopular, sendPhoto } from '../menu/menu.js';
import { type OnlinePayments, paidOnline } from '../payments/online.js';
import { addReview, REVIEW_HELP, reviewFields } from '../reviews/reviews.js';
import { createGuestGuard, guestPlace } from './guest-guard.js';
import {
  billSubtotal,
  ORDER_HELP,
  orderDetails,
  orderSchema,
  placeOrder,
} from './orders.js';

const REVIEW_WITHIN_MS = 7 * 86_400_000;
const reviewSchema = z.strictObject({ orderKey: z.uuid(), ...reviewFields });
const questionSchema = z.strictObject({ question: text(200).min(2) });

/**
 * What guests can do from a table or their hotel room: read the menu, order, and follow their
 * own orders, and call a waiter. They have no account, so the secret code decides the place and restaurant.
 */
export function createGuestRoutes(
  db: Database,
  live: Live,
  assistant: Assistant,
  online: OnlinePayments,
) {
  const router = Router();
  const guest = createGuestGuard(db);

  router.get('/:token', guest, async (_req, res) => {
    const data = restaurantData(res);
    const { id, label, isRoom, calledAt, restaurantName, restaurantSlug } =
      guestPlace(res);
    const [categories, popular, bill, { gstPercent }] = await Promise.all([
      readMenu(data),
      readPopular(data),
      // Only the open bill, so guests never see what people before them ordered.
      data.bill.findUnique({
        where: isRoom ? { openStayId: id } : { openTableId: id },
        select: {
          discountPercent: true,
          onlinePayments: { select: { status: true, amountPaise: true } },
          orders: { orderBy: { number: 'asc' }, select: orderDetails },
        },
      }),
      readSettings(data),
    ]);
    const orders = bill?.orders ?? [];
    res.json({
      restaurant: restaurantName,
      slug: restaurantSlug,
      table: label,
      isRoom,
      calledAt,
      popular,
      categories: categories.filter(({ dishes }) => dishes.length > 0),
      orders,
      canPayOnline: online.isOn,
      paidOnlinePaise: paidOnline(bill?.onlinePayments ?? []),
      ...billAmounts(billSubtotal(orders), bill?.discountPercent ?? 0, gstPercent),
    });
  });

  // Far more than a real table needs, but it stops someone flooding the kitchen.
  const orderLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => guestPlace(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_ORDERS',
        'Too many orders from here. Please ask a waiter.',
      );
    },
  });

  router.post('/:token/orders', guest, orderLimit, async (req, res) => {
    const order = parseBody(orderSchema, req.body, ORDER_HELP);
    const data = restaurantData(res);
    const place = guestPlace(res);
    const { id, isNew } = await placeOrder(data, place, order);
    if (isNew) {
      live.publish(data.restaurantId, { about: 'orders', placeId: place.id });
    }
    res.status(isNew ? 201 : 200).json({ id });
  });

  const callLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 10,
    keyGenerator: (_req, res) => guestPlace(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, 'TOO_MANY_CALLS', 'A waiter has been told. Please wait.');
    },
  });

  router.post('/:token/call', guest, callLimit, async (_req, res) => {
    const data = restaurantData(res);
    const { id, isRoom } = guestPlace(res);
    // Calling again keeps the first time, so the waiter sees how long the guests waited.
    const call = { where: { id, calledAt: null }, data: { calledAt: new Date() } };
    const { count } = await (isRoom
      ? data.stay.updateMany(call)
      : data.diningTable.updateMany(call));
    if (count > 0) live.publish(data.restaurantId, { about: 'orders', placeId: id });
    res.status(204).end();
  });

  const payLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 10,
    keyGenerator: (_req, res) => guestPlace(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, 'TOO_MANY_PAYMENTS', 'Please pay the waiter instead.');
    },
  });

  router.post('/:token/pay', guest, payLimit, async (req, res) => {
    const token = String(req.params.token);
    res.json({ url: await online.start(restaurantData(res), guestPlace(res), token) });
  });

  router.post('/:token/payments/:id/check', guest, async (req, res) => {
    const noPayment = new HttpError(404, 'NOT_FOUND', 'This payment no longer exists.');
    const id = parseId(req.params.id, noPayment);
    res.json(await online.check(restaurantData(res), guestPlace(res), id));
  });

  /** The key of an order is known only to the phone that sent it, so it proves the visit. */
  router.post('/:token/review', guest, async (req, res) => {
    const { orderKey, ...review } = parseBody(reviewSchema, req.body, REVIEW_HELP);
    const data = restaurantData(res);
    const { id, isRoom } = guestPlace(res);
    const order = await data.order.findFirst({
      where: {
        clientKey: orderKey,
        status: 'SERVED',
        bill: {
          ...(isRoom ? { stayId: id } : { tableId: id }),
          closedAt: { gte: new Date(Date.now() - REVIEW_WITHIN_MS) },
        },
      },
      select: { billId: true },
    });
    if (!order) {
      throw new HttpError(
        409,
        'NOT_PAID',
        'You can review your visit after you have eaten and paid.',
      );
    }
    await addReview(data, { billId: order.billId }, review);
    res.status(204).end();
  });

  const questionLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 15,
    keyGenerator: (_req, res) => guestPlace(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_QUESTIONS',
        'That was a lot of questions. Please wait a few minutes.',
      );
    },
  });

  router.post('/:token/suggest', guest, questionLimit, async (req, res) => {
    const { question } = parseBody(
      questionSchema,
      req.body,
      'Say what you feel like, in up to 200 letters.',
    );
    const categories = await readMenu(restaurantData(res));
    const dishes = categories.flatMap(({ name: category, dishes }) =>
      dishes
        .filter(({ isAvailable }) => isAvailable)
        .map(({ id, name, description, pricePaise, diet }) => ({
          id,
          name,
          description,
          category,
          pricePaise,
          diet,
        })),
    );
    res.json(await assistant.advise(question, dishes));
  });

  router.get('/:token/photos/:id', guest, async (req, res) => {
    await sendPhoto(restaurantData(res), req.params.id, res);
  });

  router.get('/:token/live', guest, (_req, res) => {
    const place = guestPlace(res);
    live.stream(
      res,
      restaurantData(res).restaurantId,
      ({ about, placeId }) => about === 'menu' || placeId === place.id,
    );
  });

  return router;
}
