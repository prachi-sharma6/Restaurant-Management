import type { Database } from '../db/client.js';
import type { RestaurantData } from '../db/restaurant-data.js';
import { Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { canStay, nightsOf, toDate, today } from './dates.js';

export interface NewStay {
  clientKey: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  phone: string;
  /** What the guest saw, so nobody pays a price they did not agree to. */
  totalPaise: number;
}

/** Nights that start on a Friday or Saturday cost the weekend price, if there is one. */
export const priceOf = (
  type: { pricePaise: number; weekendPricePaise: number | null },
  nights: Date[],
) =>
  nights.reduce((sum, night) => {
    const isWeekend = night.getUTCDay() === 5 || night.getUTCDay() === 6;
    return sum + ((isWeekend && type.weekendPricePaise) || type.pricePaise);
  }, 0);

const isPrismaError = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/**
 * Every room type for this many guests, at every place, with how many rooms are free for the
 * whole stay. Travellers compare places, so this reads across restaurants. It returns only
 * what a place advertises, never a booking or a guest.
 */
export async function findRooms(
  db: Database,
  { checkIn, checkOut, guests }: { checkIn: string; checkOut: string; guests: number },
) {
  const [from, to] = [toDate(checkIn), toDate(checkOut)];
  const types = await db.roomType.findMany({
    where: { sleeps: { gte: guests }, rooms: { some: {} } },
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
      restaurant: { select: { name: true, slug: true, city: true } },
      _count: {
        select: {
          rooms: { where: { nights: { none: { night: { gte: from, lt: to } } } } },
        },
      },
    },
  });
  const nights = nightsOf(from, to);
  return types.map(({ restaurant, _count, ...type }) => ({
    ...type,
    place: restaurant,
    totalPaise: priceOf(type, nights),
    roomsLeft: _count.rooms,
  }));
}

/** Enough for a rush on one room type. Each retry means that somebody else got a room. */
const MAX_ATTEMPTS = 50;

/**
 * Books a free room of this type. Looking for one is only a good guess, because others book at
 * the same time. The unique rule on nights decides, and the loser tries another room.
 */
export async function bookStay(
  data: RestaurantData,
  roomTypeId: string,
  wanted: NewStay,
) {
  const { restaurantId } = data;
  const { clientKey, guestName, phone, guests } = wanted;
  const [checkIn, checkOut] = [toDate(wanted.checkIn), toDate(wanted.checkOut)];
  const nights = nightsOf(checkIn, checkOut);

  for (let attempt = 1; ; attempt++) {
    const saved = await data.stay.findUnique({
      where: { restaurantId_clientKey: { restaurantId, clientKey } },
      select: { token: true },
    });
    if (saved) return { token: saved.token, isNew: false };

    if (!canStay(wanted.checkIn, wanted.checkOut)) {
      throw new HttpError(409, 'DATES_CLOSED', 'These dates can’t be booked.');
    }
    const type = await data.roomType.findUnique({ where: { id: roomTypeId } });
    if (!type) throw new HttpError(404, 'NOT_FOUND', 'This room is no longer offered.');
    if (guests > type.sleeps) {
      throw new HttpError(
        409,
        'TOO_MANY_GUESTS',
        'This room is too small for your group.',
      );
    }
    const totalPaise = priceOf(type, nights);
    if (totalPaise !== wanted.totalPaise) {
      throw new HttpError(
        409,
        'PRICE_CHANGED',
        'The price has just changed. Search again to see the new one.',
      );
    }
    const room = await data.room.findFirst({
      where: { roomTypeId, nights: { none: { night: { gte: checkIn, lt: checkOut } } } },
      orderBy: { label: 'asc' },
    });
    if (!room) {
      throw new HttpError(
        409,
        'ROOM_TAKEN',
        'The last room for these dates has just been taken. Try other dates.',
      );
    }

    try {
      const token = await data.transaction(async (tx) => {
        const stay = await tx.stay.create({
          data: {
            restaurantId,
            roomId: room.id,
            roomLabel: room.label,
            roomTypeName: type.name,
            clientKey,
            guestName,
            phone,
            guests,
            checkIn,
            checkOut,
            totalPaise,
          },
        });
        // Always earliest first, so two bookings can never wait for each other forever.
        await tx.stayNight.createMany({
          data: nights.map((night) => ({
            restaurantId,
            stayId: stay.id,
            roomId: room.id,
            night,
          })),
        });
        return stay.token;
      });
      return { token, isNew: true };
    } catch (error) {
      // P2002: someone was faster. P2003: the room was deleted. Look again either way.
      const canRetry = isPrismaError(error, 'P2002') || isPrismaError(error, 'P2003');
      if (!canRetry || attempt === MAX_ATTEMPTS) throw error;
    }
  }
}

/**
 * Cancels a stay and frees its room. Guests can do this until the day before they arrive. The
 * place can do it until the stay ends, for example when nobody came.
 */
export function cancelStay(data: RestaurantData, id: string, by: 'guest' | 'place') {
  const now = toDate(today());
  return data.transaction(async (tx) => {
    const { count } = await tx.stay.updateMany({
      where: {
        id,
        cancelledAt: null,
        ...(by === 'guest' ? { checkIn: { gt: now } } : { checkOut: { gt: now } }),
      },
      data: { cancelledAt: new Date() },
    });
    if (count === 1) {
      await tx.stayNight.deleteMany({ where: { stayId: id } });
      return;
    }
    const stay = await tx.stay.findUnique({ where: { id } });
    if (!stay) throw new HttpError(404, 'NOT_FOUND', 'This booking no longer exists.');
    if (!stay.cancelledAt) {
      throw new HttpError(
        409,
        'TOO_LATE',
        by === 'guest'
          ? 'It is too late to cancel here. Please call the hotel.'
          : 'This stay is over, so it can’t be cancelled.',
      );
    }
  });
}
