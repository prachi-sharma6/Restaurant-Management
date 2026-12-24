import type { Response } from 'express';
import type { Database } from '../db/client.js';
import { forRestaurant } from '../db/restaurant-data.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import { parseId } from '../http/input.js';

interface GuestTable {
  id: string;
  label: string;
  restaurantName: string;
}

const unknownCode = () =>
  new HttpError(404, 'NOT_FOUND', 'This QR code no longer works. Please ask a waiter.');

/** Allows a request with a valid table code, for that table's restaurant only. */
export function createGuestGuard(db: Database) {
  return markAsAccessRule(async (req, res, next) => {
    const qrToken = parseId(req.params.token, unknownCode());
    const table = await db.diningTable.findUnique({
      where: { qrToken },
      select: {
        id: true,
        label: true,
        restaurantId: true,
        restaurant: { select: { name: true } },
      },
    });
    if (!table) throw unknownCode();

    const { id, label, restaurantId, restaurant } = table;
    res.locals.restaurantData = forRestaurant(db, restaurantId);
    res.locals.guestTable = { id, label, restaurantName: restaurant.name };
    next();
  });
}

export function guestTable(res: Response): GuestTable {
  const table = res.locals.guestTable as GuestTable | undefined;
  if (!table) throw new Error('This route needs a table code.');
  return table;
}
