import { z } from 'zod';
import { billAmounts } from '../billing/amounts.js';
import { financialYearOf, takeBillNumber } from '../billing/numbers.js';
import { readSettings } from '../billing/settings.js';
import type { RestaurantData, RestaurantTables } from '../db/restaurant-data.js';
import {
  type OrderStatus,
  type PaymentMethod,
  Prisma,
} from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { text } from '../http/input.js';
import { dateInIndia } from '../reservations/times.js';

/** Where an order goes: a table, or a guest's room for as long as they stay. */
export interface Place {
  id: string;
  label: string;
  isRoom: boolean;
}

/** An order as a guest's phone or a waiter sends it. */
export const orderSchema = z.strictObject({
  clientKey: z.uuid(),
  note: text(200).default(''),
  /** What the person saw, so nobody pays a price they did not agree to. */
  totalPaise: z.int().min(0),
  items: z
    .array(z.strictObject({ dishId: z.uuid(), quantity: z.int().min(1).max(20) }))
    .min(1)
    .max(40)
    .refine((items) => new Set(items.map(({ dishId }) => dishId)).size === items.length),
});
export type NewOrder = z.output<typeof orderSchema>;
export const ORDER_HELP = 'Choose at least one dish, and up to 20 of each.';

export const UNFINISHED: OrderStatus[] = ['NEW', 'PREPARING', 'READY'];

/** Which statuses an order may come from. */
const COMES_FROM: Record<Exclude<OrderStatus, 'NEW'>, OrderStatus[]> = {
  PREPARING: ['NEW'],
  READY: ['PREPARING'],
  SERVED: ['READY'],
  CANCELLED: UNFINISHED,
};

export const orderDetails = {
  id: true,
  number: true,
  status: true,
  note: true,
  createdAt: true,
  items: {
    orderBy: { id: 'asc' },
    select: { id: true, name: true, diet: true, pricePaise: true, quantity: true },
  },
} satisfies Prisma.OrderSelect;

type Priced = { pricePaise: number; quantity: number };
export const totalOf = (items: Priced[]) =>
  items.reduce((sum, { pricePaise, quantity }) => sum + pricePaise * quantity, 0);

/** The price of everything ordered so far, before discount and tax. Cancelled orders are free. */
export const billSubtotal = (orders: { status: OrderStatus; items: Priced[] }[]) =>
  totalOf(orders.flatMap(({ status, items }) => (status === 'CANCELLED' ? [] : items)));

const isPrismaError = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** Another request opened or closed the same bill at the same moment. */
class BillMoved extends Error {}

/**
 * Locks an open bill until the transaction ends, by writing to it. Adding an order and closing
 * the bill both do this first, so an order can never slip onto a bill that is being paid.
 */
async function lockOpenBill(tx: RestaurantTables, id: string) {
  const { count } = await tx.bill.updateMany({
    where: { id, closedAt: null },
    data: { updatedAt: new Date() },
  });
  return count === 1;
}

export async function lockBillToChange(tx: RestaurantTables, id: string) {
  if (await lockOpenBill(tx, id)) return;
  if (await tx.bill.findUnique({ where: { id } })) {
    throw new HttpError(409, 'BILL_CLOSED', 'This bill is already closed.');
  }
  throw new HttpError(404, 'NOT_FOUND', 'This bill no longer exists.');
}

async function openBill(tx: RestaurantTables, restaurantId: string, place: Place) {
  const { id: placeId, label: tableLabel, isRoom } = place;
  const current = await tx.bill.findUnique({
    where: isRoom ? { openStayId: placeId } : { openTableId: placeId },
  });
  if (current) {
    if (!(await lockOpenBill(tx, current.id))) throw new BillMoved();
    return current.id;
  }
  const { id } = await tx.bill.create({
    data: {
      restaurantId,
      tableLabel,
      ...(isRoom
        ? { stayId: placeId, openStayId: placeId }
        : { tableId: placeId, openTableId: placeId }),
    },
  });
  return id;
}

async function addOrder(
  tx: RestaurantTables,
  restaurantId: string,
  place: Place,
  { clientKey, note, totalPaise, items }: NewOrder,
) {
  const dishes = await tx.menuItem.findMany({
    where: { id: { in: items.map(({ dishId }) => dishId) } },
  });
  const byId = new Map(dishes.map((dish) => [dish.id, dish]));
  const lines = items.map(({ dishId, quantity }) => {
    const dish = byId.get(dishId);
    if (!dish) {
      throw new HttpError(
        409,
        'MENU_CHANGED',
        'A dish in your order is no longer on the menu. Check your order and try again.',
      );
    }
    if (!dish.isAvailable) {
      throw new HttpError(
        409,
        'SOLD_OUT',
        `${dish.name} has just sold out. Remove it to order the rest.`,
      );
    }
    const { name, diet, pricePaise } = dish;
    return { restaurantId, name, diet, pricePaise, quantity };
  });
  if (totalOf(lines) !== totalPaise) {
    throw new HttpError(
      409,
      'MENU_CHANGED',
      'A price has just changed. Check the new total and order again.',
    );
  }

  const billId = await openBill(tx, restaurantId, place);
  const number = (await tx.order.count({ where: { billId } })) + 1;
  const { id } = await tx.order.create({
    data: { restaurantId, billId, number, clientKey, note },
  });
  await tx.orderItem.createMany({
    data: lines.map((line) => ({ ...line, orderId: id })),
  });
  return id;
}

/** Saves an order. The same order sent twice, even at the same moment, is saved once. */
export async function placeOrder(data: RestaurantData, place: Place, order: NewOrder) {
  const { restaurantId } = data;
  const { clientKey } = order;
  for (let attempt = 1; ; attempt++) {
    const saved = await data.order.findUnique({
      where: { restaurantId_clientKey: { restaurantId, clientKey } },
    });
    if (saved) return { id: saved.id, isNew: false };
    try {
      const id = await data.transaction((tx) => addOrder(tx, restaurantId, place, order));
      return { id, isNew: true };
    } catch (error) {
      if (isPrismaError(error, 'P2003')) {
        throw new HttpError(
          404,
          'NOT_FOUND',
          `This ${place.isRoom ? 'stay' : 'table'} no longer exists.`,
        );
      }
      // Two first orders for one place, or a bill closed just now: look again.
      const canRetry = error instanceof BillMoved || isPrismaError(error, 'P2002');
      if (!canRetry || attempt === 5) throw error;
    }
  }
}

/** Moves an order on. Returns the id of its table or stay. */
export async function moveOrder(
  data: RestaurantData,
  id: string,
  status: Exclude<OrderStatus, 'NEW'>,
) {
  // One step, so two people pressing at once cannot both move it.
  const { count } = await data.order.updateMany({
    where: { id, status: { in: COMES_FROM[status] } },
    data: { status },
  });
  const order = await data.order.findUnique({
    where: { id },
    select: { status: true, bill: { select: { tableId: true, stayId: true } } },
  });
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'This order no longer exists.');
  // Pressing twice, or a retry after a lost answer, is not a problem.
  if (count === 0 && order.status !== status) {
    throw new HttpError(
      409,
      'ORDER_MOVED',
      'Someone else has already changed this order.',
    );
  }
  return order.bill.tableId ?? order.bill.stayId;
}

interface Payment {
  /** What the waiter saw and collected. */
  totalPaise: number;
  paymentMethod: PaymentMethod | null;
  closedBy: string;
}

/** Closes a bill once everything is served. Returns the id of its table or stay. */
export function closeBill(data: RestaurantData, id: string, payment: Payment) {
  return data.transaction(async (tx) => {
    await lockBillToChange(tx, id);
    const orders = await tx.order.findMany({
      where: { billId: id },
      select: { status: true, items: { select: { pricePaise: true, quantity: true } } },
    });
    if (orders.some(({ status }) => UNFINISHED.includes(status))) {
      throw new HttpError(
        409,
        'ORDERS_UNFINISHED',
        'Serve or cancel every order before closing the bill.',
      );
    }
    const bill = await tx.bill.findUniqueOrThrow({
      where: { id },
      select: { discountPercent: true, restaurant: { select: { name: true } } },
    });
    const settings = await readSettings(tx);
    const amounts = billAmounts(
      billSubtotal(orders),
      bill.discountPercent,
      settings.gstPercent,
    );
    const { subtotalPaise, totalPaise } = amounts;
    if (totalPaise !== payment.totalPaise) {
      throw new HttpError(
        409,
        'TOTAL_CHANGED',
        'The total has just changed. Check it and try again.',
      );
    }
    if (totalPaise > 0 && !payment.paymentMethod) {
      throw new HttpError(400, 'BAD_REQUEST', 'Choose how the guests paid.');
    }
    // Orders that were all cancelled are not a sale, so they use up no number. Taking one also
    // makes other payments wait, so the time after it keeps numbers and times in the same order.
    const date = dateInIndia();
    const financialYear = financialYearOf(date);
    const number =
      subtotalPaise > 0
        ? await takeBillNumber(tx, data.restaurantId, financialYear)
        : null;
    const closedAt = new Date();
    const { tableId, stayId } = await tx.bill.update({
      where: { id },
      data: {
        ...amounts,
        closedAt,
        openTableId: null,
        openStayId: null,
        number,
        financialYear: number && financialYear,
        businessDate: new Date(date),
        sellerName: settings.businessName || bill.restaurant.name,
        sellerAddress: settings.address,
        sellerGstin: settings.gstin,
        closedBy: payment.closedBy,
        paymentMethod: totalPaise > 0 ? payment.paymentMethod : null,
      },
    });
    return tableId ?? stayId;
  });
}
