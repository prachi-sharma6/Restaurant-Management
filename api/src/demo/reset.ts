import type { Database } from '../db/client.js';
import {
  SAMPLE_PHONE,
  sampleEmails,
  sampleRestaurants,
  sampleReviews,
  sampleStays,
} from '../db/sample-data.js';
import { addSampleData, demoPasswordHash } from '../db/seed.js';
import type { Prisma } from '../generated/prisma/client.js';
import { addSamplePhotos, samplePhotos } from './sample-photos.js';
import { addSampleBills } from './sample-bills.js';
import type { Live } from '../live/live.js';
import { nightsOf, toDate, today } from '../rooms/dates.js';
import { DAY_MS } from '../reservations/times.js';

const RESET_EVERY_MS = 60 * 60 * 1000;
const ATTEMPTS = 3;

/** Resets happen on the full hour, so every server and page agrees on the time. */
export const nextResetAt = (now = Date.now()) =>
  new Date((Math.floor(now / RESET_EVERY_MS) + 1) * RESET_EVERY_MS);

async function addSampleStays(tx: Prisma.TransactionClient) {
  const start = toDate(today()).getTime();
  for (const { room: label, from, nights, guests, guestName } of sampleStays) {
    const room = await tx.room.findFirstOrThrow({
      where: { label },
      include: { roomType: true },
    });
    const { id: roomId, restaurantId, roomType } = room;
    const checkIn = new Date(start + from * DAY_MS);
    const checkOut = new Date(checkIn.getTime() + nights * DAY_MS);
    const { id: stayId } = await tx.stay.create({
      data: {
        restaurantId,
        roomId,
        roomLabel: label,
        roomTypeName: roomType.name,
        clientKey: crypto.randomUUID(),
        guestName,
        phone: SAMPLE_PHONE,
        guests,
        checkIn,
        checkOut,
        totalPaise: nights * roomType.pricePaise,
      },
    });
    await tx.stayNight.createMany({
      data: nightsOf(checkIn, checkOut).map((night) => ({
        restaurantId,
        stayId,
        roomId,
        night,
      })),
    });
  }
}

/** Reviews of each sample restaurant's latest bills. */
async function addSampleReviews(tx: Prisma.TransactionClient) {
  for (const { id: restaurantId } of await tx.restaurant.findMany()) {
    const bills = await tx.bill.findMany({
      where: { restaurantId, number: { not: null } },
      orderBy: { closedAt: 'desc' },
      take: sampleReviews.length,
      select: { id: true, closedAt: true },
    });
    await tx.review.createMany({
      data: bills.map(({ id: billId, closedAt }, index) => {
        const [rating, comment] = sampleReviews[index]!;
        return { restaurantId, billId, rating, comment, createdAt: closedAt! };
      }),
    });
  }
}

/**
 * Deletes everything visitors added and puts the sample data back, all or nothing. People stay
 * signed in and the sample tables and rooms keep their QR codes, so a reset does not end anyone's visit.
 *
 * Refuses to touch a database with any restaurant that is not a sample one.
 */
export async function resetDemoData(db: Database) {
  const [passwordHash, photos] = await Promise.all([demoPasswordHash(), samplePhotos()]);
  const slugs = sampleRestaurants.map(({ slug }) => slug);

  await db.$transaction(
    async (tx) => {
      const other = await tx.restaurant.findFirst({ where: { slug: { notIn: slugs } } });
      if (other) {
        throw new Error(
          `Demo mode deletes data, and "${other.name}" is not a sample restaurant. ` +
            'Turn DEMO_MODE off or use another database.',
        );
      }

      const codes = await tx.room.findMany({
        select: { restaurantId: true, label: true, qrToken: true },
      });
      await tx.$executeRaw`TRUNCATE reviews, online_payments, categories, menu_items, dish_photos, bills, orders, order_items, reservations, reservation_slots, stay_nights, stays, rooms, room_types, billing_settings, bill_counters`;
      await tx.user.deleteMany({ where: { email: { notIn: sampleEmails } } });
      for (const { slug, tables } of sampleRestaurants) {
        const restaurant = { slug };
        await tx.diningTable.deleteMany({
          where: { restaurant, label: { notIn: tables.map(({ label }) => label) } },
        });
        for (const { label, seats } of tables) {
          await tx.diningTable.updateMany({
            where: { restaurant, label },
            data: { seats, calledAt: null },
          });
        }
      }
      await addSampleData(tx, passwordHash);
      for (const { restaurantId, label, qrToken } of codes) {
        await tx.room.updateMany({ where: { restaurantId, label }, data: { qrToken } });
      }
      await addSampleStays(tx);
      await addSampleBills(tx);
      await addSampleReviews(tx);
      await addSamplePhotos(tx, photos);
    },
    { timeout: 20_000 },
  );
}

/** Resets now, then on every full hour. Fails at once if the database holds real data. */
export async function startDemoResets(db: Database, live: Live) {
  await resetDemoData(db);

  const resetAndTell = async () => {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        await resetDemoData(db);
        break;
      } catch (error) {
        // An order at the same moment can get in the way, so try again before waiting an hour.
        console.error(`Demo reset failed (${attempt} of ${ATTEMPTS})`, error);
      }
    }
    const restaurants = await db.restaurant.findMany({ select: { id: true } });
    for (const { id } of restaurants) live.publish(id, { about: 'menu' });
  };
  const schedule = () => {
    const wait = nextResetAt().getTime() - Date.now();
    setTimeout(() => {
      schedule();
      resetAndTell().catch((error) => console.error('Demo reset failed', error));
    }, wait).unref();
  };
  schedule();
}
