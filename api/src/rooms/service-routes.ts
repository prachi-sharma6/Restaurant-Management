import { type Request, type Response, Router } from 'express';
import { ipKeyGenerator, type Options, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { restaurantData } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId } from '../http/input.js';
import { toDate, today } from './dates.js';

const HELP = 'Enter the last 4 digits of the phone number you booked with.';
const digitsSchema = z.strictObject({ digits: z.string().regex(/^\d{4}$/) });

const unknownCode = () =>
  new HttpError(404, 'NOT_FOUND', 'This QR code no longer works. Please ask reception.');
const lastDigits = (phone: string) => phone.replace(/\D/g, '').slice(-4);

interface ScannedRoom {
  id: string;
  label: string;
  restaurant: { name: string };
}
const scannedRoom = (res: Response) => res.locals.room as ScannedRoom;

/**
 * What scanning the QR code in a hotel room leads to. The code stays on the wall when guests
 * leave, so it proves nothing by itself: the guest also shows that the current stay is theirs.
 */
export function createRoomServiceRoutes(db: Database) {
  const router = Router();

  const scanned = markAsAccessRule(async (req, res, next) => {
    const qrToken = parseId(req.params.token, unknownCode());
    const room = await db.room.findUnique({
      where: { qrToken },
      select: {
        id: true,
        label: true,
        restaurantId: true,
        restaurant: { select: { name: true } },
      },
    });
    if (!room) throw unknownCode();
    res.locals.restaurantData = forRestaurant(db, room.restaurantId);
    res.locals.room = room;
    next();
  });

  // Four digits are quick to guess, so only a few wrong tries are allowed.
  const limits: Partial<Options> = {
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many wrong tries. Wait 15 minutes or ask reception.',
      );
    },
  };
  const guessLimits = [
    rateLimit({
      ...limits,
      limit: 5,
      keyGenerator: (req: Request, res: Response) =>
        `${ipKeyGenerator(req.ip ?? '')} ${scannedRoom(res).id}`,
    }),
    rateLimit({ ...limits, limit: 25, keyGenerator: (_req, res) => scannedRoom(res).id }),
  ];

  router.get('/:token', scanned, (_req, res) => {
    const { label, restaurant } = scannedRoom(res);
    res.json({ restaurant: restaurant.name, room: label });
  });

  router.post('/:token/enter', scanned, ...guessLimits, async (req, res) => {
    const { digits } = parseBody(digitsSchema, req.body, HELP);
    const now = toDate(today());
    // One guest can leave on the day the next one arrives, so there may be two.
    const stays = await restaurantData(res).stay.findMany({
      where: {
        roomId: scannedRoom(res).id,
        cancelledAt: null,
        checkIn: { lte: now },
        checkOut: { gte: now },
      },
      orderBy: { checkIn: 'desc' },
      select: { phone: true, orderToken: true },
    });
    const stay = stays.find(({ phone }) => lastDigits(phone) === digits);
    if (!stay) {
      // The same answer for an empty room, so nobody learns whether someone is staying here.
      throw new HttpError(
        403,
        'WRONG_DIGITS',
        'These digits don’t match a booking for this room today.',
      );
    }
    res.json({ token: stay.orderToken });
  });

  return router;
}
