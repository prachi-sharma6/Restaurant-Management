import { type Response, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { restaurantData } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import { cancelReservation, readTimes, reserve } from './reservations.js';
import { dateInIndia, lastDate } from './times.js';

const MAX_PEOPLE = 50;

const timesSchema = z.object({
  date: z.iso.date(),
  people: z.coerce.number().int().min(1).max(MAX_PEOPLE),
});

const reservationSchema = z.strictObject({
  clientKey: z.uuid(),
  startsAt: z.iso.datetime().transform((time) => new Date(time)),
  people: z.int().min(1).max(MAX_PEOPLE),
  guestName: text(80).pipe(z.string().min(1)),
  phone: text(20).pipe(z.string().regex(/^\+?\d(?:[ -]?\d){6,14}$/)),
});

const noRestaurant = () =>
  new HttpError(404, 'NOT_FOUND', 'This restaurant doesn’t exist.');
const noReservation = () =>
  new HttpError(404, 'NOT_FOUND', 'This reservation doesn’t exist.');

/** Booking a table without an account, at the address a restaurant shares. */
export function createBookingRoutes(db: Database, live: Live) {
  const router = Router();

  /** Anyone may book, but only at the restaurant in the address. */
  const visitor = markAsAccessRule(async (req, res, next) => {
    const restaurant = await db.restaurant.findUnique({
      where: { slug: String(req.params.slug) },
      select: { id: true, name: true },
    });
    if (!restaurant) throw noRestaurant();
    res.locals.restaurantData = forRestaurant(db, restaurant.id);
    res.locals.restaurantName = restaurant.name;
    next();
  });

  /** The secret address from booking opens that one reservation and nothing else. */
  const holder = markAsAccessRule(async (req, res, next) => {
    const token = parseId(req.params.token, noReservation());
    const reservation = await db.reservation.findUnique({
      where: { token },
      select: { id: true, restaurantId: true },
    });
    if (!reservation) throw noReservation();
    res.locals.restaurantData = forRestaurant(db, reservation.restaurantId);
    res.locals.reservationId = reservation.id;
    next();
  });
  const reservationId = (res: Response) => res.locals.reservationId as string;

  // Without accounts, this is what stops someone from filling a whole evening.
  const bookingLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_RESERVATIONS',
        'Too many reservations from here. Please call the restaurant.',
      );
    },
  });

  router.get('/reservations/:token', holder, async (_req, res) => {
    const reservation = await restaurantData(res).reservation.findUniqueOrThrow({
      where: { id: reservationId(res) },
      select: {
        guestName: true,
        people: true,
        startsAt: true,
        cancelledAt: true,
        restaurant: { select: { name: true, slug: true } },
      },
    });
    res.json({ reservation });
  });

  router.post('/reservations/:token/cancel', holder, async (_req, res) => {
    const data = restaurantData(res);
    await cancelReservation(data, reservationId(res));
    live.publish(data.restaurantId, { about: 'reservations' });
    res.status(204).end();
  });

  router.get('/restaurants/:slug', visitor, async (req, res) => {
    const data = restaurantData(res);
    const { date, people } = parseBody(
      timesSchema,
      { date: dateInIndia(), people: 2, ...req.query },
      'Choose a date and how many people are coming.',
    );
    const [times, largest] = await Promise.all([
      readTimes(data, date, people),
      data.diningTable.aggregate({ _max: { seats: true } }),
    ]);
    res.json({
      restaurant: res.locals.restaurantName,
      firstDate: dateInIndia(),
      lastDate: lastDate(),
      maxPeople: largest._max.seats ?? 0,
      date,
      people,
      times,
    });
  });

  router.post(
    '/restaurants/:slug/reservations',
    visitor,
    bookingLimit,
    async (req, res) => {
      const wanted = parseBody(
        reservationSchema,
        req.body,
        'Enter your name and a phone number, such as 98765 43210.',
      );
      const data = restaurantData(res);
      const { token, isNew } = await reserve(data, wanted);
      if (isNew) live.publish(data.restaurantId, { about: 'reservations' });
      res.status(isNew ? 201 : 200).json({ token });
    },
  );

  return router;
}
