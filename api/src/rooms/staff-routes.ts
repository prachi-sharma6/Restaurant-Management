import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { Amenity } from '../generated/prisma/client.js';
import { explain, HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import type { Live } from '../live/live.js';
import { sortTables } from '../tables/sort.js';
import { toDate, today, toText } from './dates.js';
import { MAX_GUESTS } from './guest-routes.js';
import { cancelStay } from './stays.js';

const typeSchema = z.strictObject({
  name: text(60).min(1),
  description: text(300).default(''),
  beds: text(60).min(1),
  sleeps: z.int().min(1).max(MAX_GUESTS),
  pricePaise: z.int().min(100).max(1_000_000_00),
  weekendPricePaise: z.int().min(100).max(1_000_000_00).nullable().default(null),
  amenities: z
    .array(z.enum(Amenity))
    .transform((all) => [...new Set(all)])
    .default([]),
});
const typeChangesSchema = z
  .strictObject({
    ...typeSchema.shape,
    description: text(300),
    weekendPricePaise: typeSchema.shape.weekendPricePaise.unwrap(),
    amenities: typeSchema.shape.amenities.unwrap(),
  })
  .partial();
const roomSchema = z.strictObject({ label: text(20).min(1) });

const TYPE_HELP = `Check the room type: it needs a name, beds, a price and 1 to ${MAX_GUESTS} guests.`;
const ROOM_HELP = 'Enter a room number of up to 20 characters.';

const noType = () => new HttpError(404, 'NOT_FOUND', 'This room type no longer exists.');
const noRoom = () => new HttpError(404, 'NOT_FOUND', 'This room no longer exists.');
const noStay = () => new HttpError(404, 'NOT_FOUND', 'This booking no longer exists.');
const typeErrors = {
  P2002: () =>
    new HttpError(409, 'NAME_TAKEN', 'You already have a room type with this name.'),
  P2025: noType,
};

/** Rooms and stays for restaurant admins, limited to their own restaurant's data. */
export function createHotelRoutes(allow: RoleGuard, live: Live) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const data = restaurantData(res);
    const [types, stays] = await Promise.all([
      data.roomType.findMany({
        orderBy: [{ pricePaise: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          description: true,
          beds: true,
          sleeps: true,
          pricePaise: true,
          weekendPricePaise: true,
          amenities: true,
          rooms: { select: { id: true, label: true } },
        },
      }),
      data.stay.findMany({
        where: { cancelledAt: null, checkOut: { gte: toDate(today()) } },
        orderBy: [{ checkIn: 'asc' }, { roomLabel: 'asc' }],
        select: {
          id: true,
          roomId: true,
          roomLabel: true,
          roomTypeName: true,
          guestName: true,
          phone: true,
          guests: true,
          checkIn: true,
          checkOut: true,
          totalPaise: true,
        },
      }),
    ]);
    res.json({
      today: today(),
      types: types.map((type) => ({ ...type, rooms: sortTables(type.rooms) })),
      stays: stays.map((stay) => ({
        ...stay,
        checkIn: toText(stay.checkIn),
        checkOut: toText(stay.checkOut),
      })),
    });
  });

  router.post('/types', admin, async (req, res) => {
    const type = parseBody(typeSchema, req.body, TYPE_HELP);
    const { roomType, restaurantId } = restaurantData(res);
    const { id } = await explain(
      roomType.create({ data: { ...type, restaurantId } }),
      typeErrors,
    );
    res.status(201).json({ id });
  });

  router.patch('/types/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noType());
    const data = parseBody(typeChangesSchema, req.body, TYPE_HELP);
    await explain(
      restaurantData(res).roomType.update({ where: { id }, data }),
      typeErrors,
    );
    res.status(204).end();
  });

  router.delete('/types/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noType());
    await explain(restaurantData(res).roomType.delete({ where: { id } }), {
      P2003: () =>
        new HttpError(409, 'TYPE_IN_USE', 'Delete the rooms of this type first.'),
      P2025: noType,
    });
    res.status(204).end();
  });

  router.post('/types/:id/rooms', admin, async (req, res) => {
    const roomTypeId = parseId(req.params.id, noType());
    const { label } = parseBody(roomSchema, req.body, ROOM_HELP);
    const { room, restaurantId } = restaurantData(res);
    const { id } = await explain(
      room.create({ data: { restaurantId, roomTypeId, label } }),
      {
        P2002: () =>
          new HttpError(409, 'NAME_TAKEN', 'You already have a room with this number.'),
        P2003: noType,
      },
    );
    res.status(201).json({ id });
  });

  router.delete('/rooms/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noRoom());
    const { room, stay, stayNight } = restaurantData(res);
    // Past and cancelled stays keep the room's number. Others make the database refuse.
    const now = toDate(today());
    await stayNight.deleteMany({
      where: { roomId: id, stay: { checkOut: { lte: now } } },
    });
    await stay.updateMany({
      where: {
        roomId: id,
        OR: [{ cancelledAt: { not: null } }, { checkOut: { lte: now } }],
      },
      data: { roomId: null },
    });
    await explain(room.delete({ where: { id } }), {
      P2003: () =>
        new HttpError(409, 'ROOM_IN_USE', 'This room is booked. Cancel its stays first.'),
      P2025: noRoom,
    });
    res.status(204).end();
  });

  router.post('/rooms/:id/new-code', admin, async (req, res) => {
    const id = parseId(req.params.id, noRoom());
    await explain(
      restaurantData(res).room.update({
        where: { id },
        data: { qrToken: randomUUID() },
      }),
      { P2025: noRoom },
    );
    res.status(204).end();
  });

  router.post('/stays/:id/cancel', admin, async (req, res) => {
    const data = restaurantData(res);
    await cancelStay(data, parseId(req.params.id, noStay()), 'place');
    live.publish(data.restaurantId, { about: 'stays' });
    res.status(204).end();
  });

  return router;
}
