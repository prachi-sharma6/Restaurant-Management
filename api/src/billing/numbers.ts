import type { RestaurantTables } from '../db/restaurant-data.js';

/** India's financial year starts in April. 2026 stands for April 2026 to March 2027. */
export function financialYearOf(date: string) {
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 4 ? year : year - 1;
}

/** GST allows at most 16 characters, for example "2026-27/0042". */
export const billNumber = (financialYear: number, number: number) =>
  `${financialYear}-${String((financialYear + 1) % 100).padStart(2, '0')}/${String(number).padStart(4, '0')}`;

/**
 * Takes the next number of the year. Must run inside the transaction that closes the bill: the
 * counter stays locked until that ends, and goes back if it fails, so no number is ever
 * skipped or used twice.
 */
export async function takeBillNumber(
  tx: RestaurantTables,
  restaurantId: string,
  financialYear: number,
) {
  await tx.billCounter.createMany({
    data: [{ restaurantId, financialYear }],
    skipDuplicates: true,
  });
  const { last } = await tx.billCounter.update({
    where: { restaurantId_financialYear: { restaurantId, financialYear } },
    data: { last: { increment: 1 } },
  });
  return last;
}

/** The number as printed. Bills from before GST billing have none. */
export const numberOf = (bill: {
  financialYear: number | null;
  number: number | null;
}) =>
  bill.financialYear && bill.number ? billNumber(bill.financialYear, bill.number) : '';
