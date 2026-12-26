import { type Response, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { allowAnyone, restaurantData } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import type { Mailer } from '../email/mailer.js';
import { addReview, REVIEW_HELP, reviewFields } from '../reviews/reviews.js';
import {
  addDays,
  canStay,
  DAYS_AHEAD,
  MAX_NIGHTS,
  today,
  toDate,
  toText,
} from './dates.js';
import { bookStay, cancelStay, findRooms } from './stays.js';

export const MAX_GUESTS = 10;

const searchSchema = z.object({
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  guests: z.coerce.number().int().min(1).max(MAX_GUESTS),
});
const staySchema = z.strictObject({
  clientKey: z.uuid(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  guests: z.int().min(1).max(MAX_GUESTS),
  guestName: text(80).pipe(z.string().min(1)),
  phone: text(20).pipe(z.string().regex(/^\+?\d(?:[ -]?\d){6,14}$/)),
  totalPaise: z.int().min(0),
  /** Only used to send the confirmation. It is never saved. */
  email: z.email().max(254).optional(),
});

interface Mail {
  mailer: Mailer;
  publicUrl: string;
}

/** How long after leaving a guest can still write a review. */
const REVIEW_DAYS = 60;
const reviewSchema = z.strictObject(reviewFields);

const day = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', dateStyle: 'full' });

const noRoom = () => new HttpError(404, 'NOT_FOUND', 'This room is no longer offered.');
const noStay = () => new HttpError(404, 'NOT_FOUND', 'This booking doesn’t exist.');

interface Dates {
  checkIn: Date;
  checkOut: Date;
  cancelledAt: Date | null;
}
const canReview = ({ checkIn, checkOut, cancelledAt }: Dates) =>
  !cancelledAt &&
  checkIn <= toDate(today()) &&
  checkOut >= toDate(addDays(today(), -REVIEW_DAYS));

/** Finding and booking a room without an account. */
export function createStayRoutes(db: Database, live: Live, { mailer, publicUrl }: Mail) {
  const router = Router();

  /** Anyone may book, but only the room in the address, at the place it belongs to. */
  const visitor = markAsAccessRule(async (req, res, next) => {
    const id = parseId(req.params.roomTypeId, noRoom());
    const type = await db.roomType.findUnique({
      where: { id },
      select: { restaurantId: true, restaurant: { select: { name: true } } },
    });
    if (!type) throw noRoom();
    res.locals.restaurantData = forRestaurant(db, type.restaurantId);
    res.locals.hotelName = type.restaurant.name;
    next();
  });

  /** The secret address from booking opens that one stay and nothing else. */
  const holder = markAsAccessRule(async (req, res, next) => {
    const token = parseId(req.params.token, noStay());
    const stay = await db.stay.findUnique({
      where: { token },
      select: { id: true, restaurantId: true },
    });
    if (!stay) throw noStay();
    res.locals.restaurantData = forRestaurant(db, stay.restaurantId);
    res.locals.stayId = stay.id;
    next();
  });
  const stayId = (res: Response) => res.locals.stayId as string;

  // Without accounts, this is what stops someone from filling a whole hotel.
  const bookingLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_BOOKINGS',
        'Too many bookings from here. Please call the hotel.',
      );
    },
  });

  /** Tonight for two, unless the traveller asks for something else. */
  router.get('/search', allowAnyone, async (req, res) => {
    const firstDate = today();
    const search = parseBody(
      searchSchema,
      { checkIn: firstDate, checkOut: addDays(firstDate, 1), guests: 2, ...req.query },
      'Choose your dates and how many guests are coming.',
    );
    if (!canStay(search.checkIn, search.checkOut)) {
      throw new HttpError(
        400,
        'BAD_REQUEST',
        `Choose between 1 and ${MAX_NIGHTS} nights, starting today or later.`,
      );
    }
    res.json({
      ...search,
      firstDate,
      lastDate: addDays(firstDate, DAYS_AHEAD),
      maxGuests: MAX_GUESTS,
      sendsEmail: mailer.isOn,
      rooms: await findRooms(db, search),
    });
  });

  router.post('/rooms/:roomTypeId', visitor, bookingLimit, async (req, res) => {
    const wanted = parseBody(
      staySchema,
      req.body,
      'Enter your name and a phone number, such as 98765 43210.',
    );
    const id = parseId(req.params.roomTypeId, noRoom());
    const data = restaurantData(res);
    const { email, ...stay } = wanted;
    const { token, isNew } = await bookStay(data, id, stay);
    if (isNew) live.publish(data.restaurantId, { about: 'stays' });
    if (isNew && email) {
      const hotel = String(res.locals.hotelName);
      mailer.post({
        to: email,
        subject: `Your room at ${hotel}`,
        // Nothing the visitor typed goes in here, so nobody can send their own words.
        lines: [
          `Your room at ${hotel} is booked.`,
          `Check-in: ${day.format(toDate(wanted.checkIn))}`,
          `Check-out: ${day.format(toDate(wanted.checkOut))}`,
          `To pay at the hotel: ₹${(wanted.totalPaise / 100).toLocaleString('en-IN')}`,
          'If you did not book this, you can cancel it with the link below.',
        ],
        link: { text: 'See or cancel your booking', url: `${publicUrl}/stay/${token}` },
      });
    }
    res.status(isNew ? 201 : 200).json({ token });
  });

  router.get('/booking/:token', holder, async (_req, res) => {
    const stay = await restaurantData(res).stay.findUniqueOrThrow({
      where: { id: stayId(res) },
      select: {
        roomLabel: true,
        roomTypeName: true,
        guestName: true,
        guests: true,
        checkIn: true,
        checkOut: true,
        totalPaise: true,
        cancelledAt: true,
        orderToken: true,
        review: { select: { id: true } },
        restaurant: { select: { name: true, slug: true, city: true } },
      },
    });
    const { restaurant: place, checkIn, checkOut, orderToken, review, ...details } = stay;
    const now = toDate(today());
    const isStaying = !stay.cancelledAt && checkIn <= now && checkOut >= now;
    res.json({
      stay: {
        ...details,
        place,
        checkIn: toText(checkIn),
        checkOut: toText(checkOut),
        canCancel: !stay.cancelledAt && checkIn > now,
        /** Opens room service, only while the guest is here. */
        orderToken: isStaying ? orderToken : null,
        canReview: !review && canReview(stay),
      },
    });
  });

  router.post('/booking/:token/review', holder, async (req, res) => {
    const review = parseBody(reviewSchema, req.body, REVIEW_HELP);
    const data = restaurantData(res);
    const id = stayId(res);
    const stay = await data.stay.findUniqueOrThrow({ where: { id } });
    if (!canReview(stay)) {
      throw new HttpError(
        409,
        'NOT_STAYED',
        'You can review your stay from the day you arrive.',
      );
    }
    await addReview(data, { stayId: id }, review);
    res.status(204).end();
  });

  router.post('/booking/:token/cancel', holder, async (_req, res) => {
    const data = restaurantData(res);
    await cancelStay(data, stayId(res), 'guest');
    live.publish(data.restaurantId, { about: 'stays' });
    res.status(204).end();
  });

  return router;
}
