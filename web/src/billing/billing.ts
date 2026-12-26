/** What a waiter can take by hand. */
export const PAYMENTS_BY_HAND = { UPI: 'UPI', CARD: 'Card', CASH: 'Cash' };
export const PAYMENTS = { ...PAYMENTS_BY_HAND, ONLINE: 'Online payment' };
export type PaymentMethod = keyof typeof PAYMENTS;

export interface BillAmounts {
  subtotalPaise: number;
  discountPercent: number;
  discountPaise: number;
  gstPercent: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
}

export interface BillingSettings {
  businessName: string;
  address: string;
  gstin: string;
  gstPercent: number;
  waiterDiscountPercent: number;
}

/** The date in India now, for example "2027-01-31". */
export const todayInIndia = (now = Date.now()) =>
  new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);

export const billsText = (count: number) => (count === 1 ? '1 bill' : `${count} bills`);
