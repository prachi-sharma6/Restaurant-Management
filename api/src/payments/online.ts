import { randomUUID } from 'node:crypto';
import { billAmounts } from '../billing/amounts.js';
import { readSettings } from '../billing/settings.js';
import type { RestaurantData } from '../db/restaurant-data.js';
import { type OnlinePayment, Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import type { Live } from '../live/live.js';
import { billSubtotal, closeBill, type Place, UNFINISHED } from '../orders/orders.js';
import type { LinkStatus, PaymentProvider } from './razorpay.js';

/** Razorpay accepts 15 minutes or more. */
const LINK_MS = 20 * 60_000;
const WATCH_EVERY_MS = 10_000;

const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
const noPayment = () => new HttpError(404, 'NOT_FOUND', 'This payment no longer exists.');

/** The payment service did not answer, so nobody knows yet whether the guests paid. */
const noAnswer = (message: string) => (error: unknown) => {
  if (error instanceof HttpError) throw error;
  console.error('The payment service failed', error);
  throw new HttpError(503, 'PAYMENT_SERVICE_DOWN', message);
};

export const paidOnline = (payments: { status: LinkStatus; amountPaise: number }[]) =>
  payments.reduce(
    (sum, { status, amountPaise }) => sum + (status === 'PAID' ? amountPaise : 0),
    0,
  );

interface Options {
  /** Leave out to turn online payment off. */
  provider?: PaymentProvider;
  live: Live;
  /** Where guests come back to, such as https://example.com */
  publicUrl: string;
}

/**
 * Lets guests pay their own bill. The payment service is always asked whether the money
 * arrived. Nothing a browser says, not even the address it returns to, counts as proof.
 */
export function createOnlinePayments({ provider, live, publicUrl }: Options) {
  const on = () => {
    if (!provider) {
      throw new HttpError(409, 'NO_ONLINE_PAYMENT', 'Please pay the waiter instead.');
    }
    return provider;
  };

  /** Closes the bill if online payments cover it exactly. Otherwise a waiter sorts it out. */
  const closeIfCovered = async (data: RestaurantData, billId: string) => {
    const payments = await data.onlinePayment.findMany({ where: { billId } });
    try {
      await closeBill(data, billId, {
        totalPaise: paidOnline(payments),
        paymentMethod: 'ONLINE',
        closedBy: 'Paid online',
      });
    } catch (error) {
      // The guests ordered more meanwhile, or the bill is closed already.
      if (!(error instanceof HttpError)) throw error;
    }
  };

  /** Brings a payment up to date with the payment service. */
  const settle = async (
    data: RestaurantData,
    { id, billId, linkId, status }: OnlinePayment,
  ): Promise<LinkStatus> => {
    if (status !== 'PENDING') return status;
    const now = await on().statusOf(linkId);
    if (now === 'PENDING') return now;
    const { count } = await data.onlinePayment.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: now },
    });
    if (count === 1 && now === 'PAID') {
      await closeIfCovered(data, billId);
      const bill = await data.bill.findUnique({ where: { id: billId } });
      const placeId = bill?.tableId ?? bill?.stayId;
      live.publish(data.restaurantId, { about: 'orders', placeId });
    }
    return now;
  };

  /** Guests may close their browser after paying, so the server looks for itself too. */
  const watch = (data: RestaurantData, id: string, until: number) => {
    setTimeout(() => {
      const look = async () => {
        const payment = await data.onlinePayment.findUnique({ where: { id } });
        if (!payment || (await settle(data, payment)) !== 'PENDING') return;
        if (Date.now() < until) watch(data, id, until);
      };
      look().catch((error: unknown) => {
        console.error('Could not check an online payment', error);
        if (Date.now() < until) watch(data, id, until);
      });
    }, WATCH_EVERY_MS).unref();
  };

  /** Ends a payment that has not happened yet. False if the money has just arrived. */
  const stop = async (data: RestaurantData, payment: OnlinePayment) => {
    if ((await settle(data, payment)) === 'PAID') return false;
    const still = await data.onlinePayment.findUnique({ where: { id: payment.id } });
    if (still?.status !== 'PENDING') return true;
    try {
      await on().cancel(payment.linkId);
    } catch (error) {
      // Paying at this very moment also makes cancelling fail.
      if ((await settle(data, payment)) === 'PAID') return false;
      throw error;
    }
    await data.onlinePayment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'CLOSED' },
    });
    return true;
  };

  /** Before a waiter takes money by hand, so guests never pay twice. */
  const stopFor = async (data: RestaurantData, billId: string) => {
    if (!provider) return;
    const open = await data.onlinePayment.findFirst({
      where: { billId, status: 'PENDING' },
    });
    if (!open) return;
    try {
      if (await stop(data, open)) return;
    } catch (error) {
      // Nobody can pay with an expired link, so it must not keep a restaurant from closing.
      if (open.expiresAt.getTime() < Date.now()) return;
      noAnswer(
        'The guests opened the payment page, and we can’t check if they paid. Try again in a moment.',
      )(error);
    }
    throw new HttpError(
      409,
      'JUST_PAID',
      'The guests have just paid online. Don’t take the payment again.',
    );
  };

  const startPayment = async (data: RestaurantData, place: Place, token: string) => {
    const service = on();
    const bill = await data.bill.findUnique({
      where: place.isRoom ? { openStayId: place.id } : { openTableId: place.id },
      select: {
        id: true,
        discountPercent: true,
        orders: {
          select: {
            status: true,
            items: { select: { pricePaise: true, quantity: true } },
          },
        },
        onlinePayments: true,
        restaurant: { select: { name: true } },
      },
    });
    if (!bill) throw new HttpError(409, 'NO_BILL', 'There is nothing to pay.');
    if (bill.orders.some(({ status }) => UNFINISHED.includes(status))) {
      throw new HttpError(
        409,
        'ORDERS_UNFINISHED',
        'You can pay when everything has been served.',
      );
    }
    const { gstPercent } = await readSettings(data);
    const { totalPaise } = billAmounts(
      billSubtotal(bill.orders),
      bill.discountPercent,
      gstPercent,
    );
    const amountPaise = totalPaise - paidOnline(bill.onlinePayments);
    if (amountPaise < 100) {
      throw new HttpError(409, 'NO_BILL', 'There is nothing to pay.');
    }

    const open = bill.onlinePayments.find(({ status }) => status === 'PENDING');
    // Everyone at the table gets the same link, so the bill can't be paid twice.
    if (
      open?.amountPaise === amountPaise &&
      open.expiresAt.getTime() > Date.now() + 60_000 &&
      (await settle(data, open)) === 'PENDING'
    ) {
      return open.url;
    }
    if (open && !(await stop(data, open))) {
      throw new HttpError(409, 'JUST_PAID', 'Your payment has just arrived. Thank you!');
    }

    const id = randomUUID();
    const expiresAt = new Date(Date.now() + LINK_MS);
    const link = await service.createLink({
      reference: id,
      amountPaise,
      description: `${bill.restaurant.name}, ${place.label}`,
      returnUrl: `${publicUrl}/t/${token}?payment=${id}`,
      expiresAt,
    });
    try {
      await data.onlinePayment.create({
        data: {
          id,
          restaurantId: data.restaurantId,
          billId: bill.id,
          linkId: link.id,
          url: link.url,
          amountPaise,
          expiresAt,
        },
      });
    } catch (error) {
      // The database allows one open payment per bill. Someone else was faster.
      await service.cancel(link.id);
      const other = await data.onlinePayment.findFirst({
        where: { billId: bill.id, status: 'PENDING' },
      });
      if (isTaken(error) && other) return other.url;
      throw error;
    }
    // A waiter may have taken the money while the link was being made.
    const now = await data.bill.findUnique({ where: { id: bill.id } });
    if (now?.closedAt) {
      await stopFor(data, bill.id);
      throw new HttpError(409, 'NO_BILL', 'There is nothing to pay.');
    }
    watch(data, id, expiresAt.getTime() + WATCH_EVERY_MS);
    return link.url;
  };

  return {
    isOn: provider !== undefined,

    /** The address of a payment page for what is still open on the guests' bill. */
    start(data: RestaurantData, place: Place, token: string) {
      return startPayment(data, place, token).catch(
        noAnswer('Online payment isn’t working right now. Please pay the waiter.'),
      );
    },

    /** What came of a payment made at this place. */
    async check(data: RestaurantData, place: Place, id: string) {
      const payment = await data.onlinePayment.findUnique({
        where: { id },
        include: { bill: { select: { tableId: true, stayId: true } } },
      });
      if (!payment) throw noPayment();
      const { bill, ...rest } = payment;
      if ((bill.tableId ?? bill.stayId) !== place.id) throw noPayment();
      return { status: await settle(data, rest), amountPaise: rest.amountPaise };
    },

    stopFor,
  };
}

export type OnlinePayments = ReturnType<typeof createOnlinePayments>;
