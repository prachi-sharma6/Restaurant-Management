import type { RestaurantData } from '../db/restaurant-data.js';
import { Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { canStartAt, slotsFrom, startsOn, VISIT_MS } from './times.js';

export interface NewReservation {
  clientKey: string;
  startsAt: Date;
  people: number;
  guestName: string;
  phone: string;
}

const isPrismaError = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** Tables that are big enough, smallest first, so large tables stay free for large groups. */
const fittingTables = (data: RestaurantData, people: number) =>
  data.diningTable.findMany({
    where: { seats: { gte: people } },
    orderBy: [{ seats: 'asc' }, { label: 'asc' }],
    select: { id: true, label: true },
  });

/** Which half hours are taken, as "table time". */
async function takenSlots(data: RestaurantData, tableIds: string[], slots: Date[]) {
  const taken = await data.reservationSlot.findMany({
    where: { tableId: { in: tableIds }, startsAt: { in: slots } },
    select: { tableId: true, startsAt: true },
  });
  return new Set(
    taken.map(({ tableId, startsAt }) => `${tableId} ${startsAt.toISOString()}`),
  );
}

const isFree = (taken: Set<string>, tableId: string, start: Date) =>
  slotsFrom(start).every((slot) => !taken.has(`${tableId} ${slot.toISOString()}`));

/** Every time on a date, and whether a big enough table is free for the whole visit. */
export async function readTimes(data: RestaurantData, date: string, people: number) {
  const starts = startsOn(date);
  const tables = await fittingTables(data, people);
  const slots = starts.flatMap(slotsFrom);
  const taken = await takenSlots(
    data,
    tables.map(({ id }) => id),
    slots,
  );
  return starts.map((startsAt) => ({
    startsAt,
    isFree: tables.some(({ id }) => isFree(taken, id, startsAt)),
  }));
}

/** Enough for a rush on one time. Each retry means that somebody else got a table. */
const MAX_ATTEMPTS = 50;

/**
 * Books the smallest free table. Looking for a free table is only a good guess, because others
 * book at the same time. The unique rule on slots decides, and the loser tries another table.
 */
export async function reserve(data: RestaurantData, wanted: NewReservation) {
  const { restaurantId } = data;
  const { clientKey, startsAt } = wanted;
  const slots = slotsFrom(startsAt);

  for (let attempt = 1; ; attempt++) {
    const saved = await data.reservation.findUnique({
      where: { restaurantId_clientKey: { restaurantId, clientKey } },
      select: { token: true },
    });
    if (saved) return { token: saved.token, isNew: false };

    if (!canStartAt(startsAt)) {
      throw new HttpError(
        409,
        'TIME_CLOSED',
        'This time can’t be booked. Choose another.',
      );
    }
    const tables = await fittingTables(data, wanted.people);
    const taken = await takenSlots(
      data,
      tables.map(({ id }) => id),
      slots,
    );
    const table = tables.find(({ id }) => isFree(taken, id, startsAt));
    if (!table) {
      throw new HttpError(
        409,
        'TIME_TAKEN',
        'The last table for this time has just been taken. Choose another time.',
      );
    }

    try {
      const token = await data.transaction(async (tx) => {
        const reservation = await tx.reservation.create({
          data: {
            ...wanted,
            restaurantId,
            tableId: table.id,
            tableLabel: table.label,
            endsAt: new Date(startsAt.getTime() + VISIT_MS),
          },
        });
        // Always earliest first, so two bookings can never wait for each other forever.
        await tx.reservationSlot.createMany({
          data: slots.map((slot) => ({
            restaurantId,
            reservationId: reservation.id,
            tableId: table.id,
            startsAt: slot,
          })),
        });
        return reservation.token;
      });
      return { token, isNew: true };
    } catch (error) {
      // P2002: someone was faster. P2003: the table was deleted. Look again either way.
      const canRetry = isPrismaError(error, 'P2002') || isPrismaError(error, 'P2003');
      if (!canRetry || attempt === MAX_ATTEMPTS) throw error;
    }
  }
}

/** Cancels a reservation and frees its table. Cancelling twice is not a problem. */
export function cancelReservation(data: RestaurantData, id: string) {
  return data.transaction(async (tx) => {
    const { count } = await tx.reservation.updateMany({
      where: { id, cancelledAt: null, startsAt: { gt: new Date() } },
      data: { cancelledAt: new Date() },
    });
    if (count === 1) {
      await tx.reservationSlot.deleteMany({ where: { reservationId: id } });
      return;
    }
    const reservation = await tx.reservation.findUnique({ where: { id } });
    if (!reservation) {
      throw new HttpError(404, 'NOT_FOUND', 'This reservation no longer exists.');
    }
    if (!reservation.cancelledAt) {
      throw new HttpError(
        409,
        'ALREADY_STARTED',
        'This reservation has already started, so it can’t be cancelled.',
      );
    }
  });
}
