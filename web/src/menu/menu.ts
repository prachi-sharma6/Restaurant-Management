export type Diet = 'VEG' | 'EGG' | 'NON_VEG';

export const DIETS: Record<Diet, string> = { VEG: 'Veg', EGG: 'Egg', NON_VEG: 'Non-veg' };

export interface Dish {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  diet: Diet;
  isAvailable: boolean;
  photoId: string | null;
}

export interface Category {
  id: string;
  name: string;
  dishes: Dish[];
}

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  trailingZeroDisplay: 'stripIfInteger',
});

export const formatPrice = (paise: number) => rupees.format(paise / 100);

/** The price as typed in a form, such as "249" or "249.50". */
export const priceToText = (paise: number) =>
  paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);

/** Reads the digits directly, because 1.15 * 100 is not exactly 115 in JavaScript. */
export function textToPaise(text: string): number | null {
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise <= 100_000_00 ? paise : null;
}
