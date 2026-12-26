import type { Response } from 'express';
import type { Database } from '../db/client.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import { parseId } from '../http/input.js';
import { toDate, today } from '../rooms/dates.js';
import type { Place } from './orders.js';

interface GuestPlace extends Place {
  restaurantName: string;
  restaurantSlug: string;
  calledAt: Date | null;
}

const unknownCode = () =>
  new HttpError(404, 'NOT_FOUND', 'This QR code no longer works. Please ask a waiter.');

const shared = {
  id: true,
  calledAt: true,
  restaurantId: true,
  restaurant: { select: { name: true, slug: true } },
} as const;

/** The stay that may order with this secret, from the day of arrival to the day of leaving. */
async function findStay(db: Database, orderToken: string) {
  const stay = await db.stay.findUnique({
    where: { orderToken },
    select: {
      ...shared,
      roomLabel: true,
      checkIn: true,
      checkOut: true,
      cancelledAt: true,
    },
  });
  if (!stay) return null;
  const now = toDate(today());
  if (!stay.cancelledAt && stay.checkIn > now) {
    throw new HttpError(403, 'TOO_EARLY', 'You can order from the day you arrive.');
  }
  if (stay.cancelledAt || stay.checkOut < now) {
    throw new HttpError(403, 'STAY_OVER', 'This stay is over, so ordering is closed.');
  }
  return { ...stay, label: `Room ${stay.roomLabel}`, isRoom: true };
}

/** Allows a request with the secret of a table or a current stay, for that restaurant only. */
export function createGuestGuard(db: Database) {
  return markAsAccessRule(async (req, res, next) => {
    const token = parseId(req.params.token, unknownCode());
    const table = await db.diningTable.findUnique({
      where: { qrToken: token },
      select: { ...shared, label: true },
    });
    const place = table ? { ...table, isRoom: false } : await findStay(db, token);
    if (!place) throw unknownCode();

    const { id, label, isRoom, calledAt, restaurantId, restaurant } = place;
    res.locals.restaurantData = forRestaurant(db, restaurantId);
    res.locals.guestPlace = {
      id,
      label,
      isRoom,
      calledAt,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
    } satisfies GuestPlace;
    next();
  });
}

export function guestPlace(res: Response): GuestPlace {
  const place = res.locals.guestPlace as GuestPlace | undefined;
  if (!place) throw new Error('This route needs a guest code.');
  return place;
}
