import { z } from 'zod';
import type { RestaurantTables } from '../db/restaurant-data.js';
import { text } from '../http/input.js';
import { isGstin } from './gstin.js';

/** 5% for most restaurants, 18% inside expensive hotels, 0 when no GST may be charged. */
const GST_RATES = [0, 5, 18] as const;

export const settingsSchema = z
  .strictObject({
    businessName: text(100),
    address: text(200),
    gstin: text(15).transform((value) => value.toUpperCase()),
    gstPercent: z.literal(GST_RATES),
    waiterDiscountPercent: z.int().min(0).max(100),
  })
  .refine(({ gstin }) => gstin === '' || isGstin(gstin), {
    message: 'This GSTIN is not correct. Check it for a typing mistake.',
  })
  .refine(({ gstin, gstPercent }) => gstPercent === 0 || gstin !== '', {
    message: 'Enter your GSTIN to charge GST. Only registered restaurants may charge it.',
  });
export type BillingSettings = z.output<typeof settingsSchema>;

const DEFAULTS: BillingSettings = {
  businessName: '',
  address: '',
  gstin: '',
  gstPercent: 0,
  waiterDiscountPercent: 10,
};

export async function readSettings(data: RestaurantTables): Promise<BillingSettings> {
  const saved = await data.billingSettings.findFirst({
    select: {
      businessName: true,
      address: true,
      gstin: true,
      gstPercent: true,
      waiterDiscountPercent: true,
    },
  });
  return (saved as BillingSettings | null) ?? DEFAULTS;
}
