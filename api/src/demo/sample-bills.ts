import { randomUUID } from 'node:crypto';
import { billAmounts } from '../billing/amounts.js';
import { financialYearOf } from '../billing/numbers.js';
import type { PaymentMethod, Prisma } from '../generated/prisma/client.js';
import { DAY_MS, startOfDayInIndia, dateInIndia } from '../reservations/times.js';

const DAYS = 45;
const MINUTE_MS = 60_000;
/** Lunch and dinner, in minutes after midnight. */
const MEALS = [
  { from: 12.5 * 60, minutes: 150 },
  { from: 19 * 60, minutes: 210 },
];
const PAYMENTS: PaymentMethod[] = ['UPI', 'UPI', 'UPI', 'CARD', 'CARD', 'CASH'];

/** What guests of the sample restaurants like best, so the made-up sales look like real ones. */
const FAVOURITES = [
  'Butter Naan',
  'Paneer Butter Masala',
  'Masala Chai',
  'Dal Makhani',
  'Gulab Jamun',
  'Veg Biryani',
  'Masala Dosa',
  'Filter Coffee',
  'Idli Sambar',
  'Payasam',
  'Vegetable Stew',
];
const rank = (name: string) => FAVOURITES.indexOf(name) + 1 || FAVOURITES.length + 1;

/** The same numbers for the same seed, so a reset does not change last week's sales. */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

/** Paid bills up to yesterday, so reports have something to show. Today belongs to visitors. */
export async function addSampleBills(tx: Prisma.TransactionClient) {
  const today = startOfDayInIndia().getTime();
  const restaurants = await tx.restaurant.findMany({ orderBy: { slug: 'asc' } });

  for (const [index, restaurant] of restaurants.entries()) {
    const restaurantId = restaurant.id;
    // One after the other, because a transaction has a single connection.
    const where = { restaurantId };
    const billingSettings = await tx.billingSettings.findUnique({ where });
    const byName = await tx.menuItem.findMany({ where, orderBy: { name: 'asc' } });
    const menuItems = byName.sort((a, b) => rank(a.name) - rank(b.name));
    const tables = await tx.diningTable.findMany({ where, orderBy: { label: 'asc' } });
    const user = await tx.user.findFirst({ where: { restaurantId, role: 'WAITER' } });
    const waiter = user?.name ?? '';
    const bills: Prisma.BillCreateManyInput[] = [];
    const orders: Prisma.OrderCreateManyInput[] = [];
    const items: Prisma.OrderItemCreateManyInput[] = [];
    const lastNumbers = new Map<number, number>();

    for (let day = DAYS; day >= 1; day--) {
      const midnight = today - day * DAY_MS;
      const date = dateInIndia(midnight);
      const random = randomFrom(Math.floor(midnight / DAY_MS) * 7919 + index * 104729);
      const isWeekend = [0, 6].includes(new Date(date).getUTCDay());
      const count = 4 + random(4) + (isWeekend ? 4 : 0);
      const times = Array.from({ length: count }, () => {
        const meal = MEALS[random(3) === 0 ? 0 : 1]!;
        return midnight + (meal.from + random(meal.minutes)) * MINUTE_MS;
      }).sort((a, b) => a - b);

      for (const time of times) {
        const billId = randomUUID();
        const orderId = randomUUID();
        // Dishes early in the list are picked more often, as favourites are.
        const chosen = new Set(
          Array.from({ length: 3 + random(3) }, () =>
            Math.min(random(menuItems.length), random(menuItems.length)),
          ),
        );
        const lines = [...chosen].map((position) => {
          const { name, diet, pricePaise } = menuItems[position]!;
          return {
            restaurantId,
            orderId,
            name,
            diet,
            pricePaise,
            quantity: 1 + random(3),
          };
        });
        const subtotal = lines.reduce(
          (sum, { pricePaise, quantity }) => sum + pricePaise * quantity,
          0,
        );
        const hasDiscount = random(9) === 0;
        const financialYear = financialYearOf(date);
        const number = (lastNumbers.get(financialYear) ?? 0) + 1;
        lastNumbers.set(financialYear, number);
        const createdAt = new Date(time - 55 * MINUTE_MS);

        bills.push({
          ...billAmounts(
            subtotal,
            hasDiscount ? 10 : 0,
            billingSettings?.gstPercent ?? 0,
          ),
          id: billId,
          restaurantId,
          tableLabel: tables[random(tables.length)]!.label,
          createdAt,
          closedAt: new Date(time),
          businessDate: new Date(date),
          paymentMethod: PAYMENTS[random(PAYMENTS.length)]!,
          discountReason: hasDiscount ? 'Regular guest' : '',
          discountBy: hasDiscount ? waiter : '',
          closedBy: waiter,
          financialYear,
          number,
          sellerName: billingSettings?.businessName || restaurant.name,
          sellerAddress: billingSettings?.address ?? '',
          sellerGstin: billingSettings?.gstin ?? '',
        });
        orders.push({
          id: orderId,
          restaurantId,
          billId,
          number: 1,
          clientKey: randomUUID(),
          status: 'SERVED',
          createdAt,
        });
        items.push(...lines);
      }
    }

    await tx.bill.createMany({ data: bills });
    await tx.order.createMany({ data: orders });
    await tx.orderItem.createMany({ data: items });
    await tx.billCounter.createMany({
      data: [...lastNumbers].map(([financialYear, last]) => ({
        restaurantId,
        financialYear,
        last,
      })),
    });
  }
}
