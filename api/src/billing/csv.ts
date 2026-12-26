import type { RestaurantData } from '../db/restaurant-data.js';
import type { Prisma } from '../generated/prisma/client.js';
import { numberOf } from './numbers.js';

const BATCH = 1000;
const HEADINGS = [
  'Bill number',
  'Date',
  'Time',
  'Table or room',
  'GSTIN',
  'Subtotal',
  'Discount %',
  'Discount',
  'Taxable value',
  'GST %',
  'CGST',
  'SGST',
  'Round off',
  'Total',
  'Paid by',
  'Discount reason',
  'Discount by',
  'Closed by',
];

const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
});

const rupees = (paise: number | null) => ((paise ?? 0) / 100).toFixed(2);

/** Excel runs text that starts like a formula, so such text gets a quote mark in front. */
const safe = (text: string) =>
  `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;

const line = (cells: (string | number)[]) => `${cells.join(',')}\r\n`;

export async function* billRows(data: RestaurantData, where: Prisma.BillWhereInput) {
  // The mark at the start tells Excel that the file is UTF-8, so names in Hindi stay readable.
  yield `\uFEFF${line(HEADINGS)}`;
  let after: string | undefined;
  for (;;) {
    const bills = await data.bill.findMany({
      where,
      orderBy: [{ closedAt: 'asc' }, { id: 'asc' }],
      take: BATCH,
      ...(after && { cursor: { id: after }, skip: 1 }),
    });
    yield bills
      .map((bill) =>
        line([
          safe(numberOf(bill)),
          bill.businessDate!.toISOString().slice(0, 10),
          time.format(bill.closedAt!),
          safe(bill.tableLabel),
          safe(bill.sellerGstin),
          rupees(bill.subtotalPaise),
          bill.discountPercent,
          rupees(bill.discountPaise),
          rupees(bill.subtotalPaise! - bill.discountPaise!),
          bill.gstPercent!,
          rupees(bill.cgstPaise),
          rupees(bill.sgstPaise),
          rupees(bill.roundOffPaise),
          rupees(bill.totalPaise),
          bill.paymentMethod ?? '',
          safe(bill.discountReason),
          safe(bill.discountBy),
          safe(bill.closedBy),
        ]),
      )
      .join('');
    if (bills.length < BATCH) return;
    after = bills.at(-1)!.id;
  }
}
