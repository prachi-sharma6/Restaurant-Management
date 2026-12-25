import { DAY_MS, dateInIndia } from '../reservations/times.js';

export const MAX_NIGHTS = 30;
export const DAYS_AHEAD = 365;

/** Nights are plain dates such as "2027-01-31", kept in the database without a time. */
export const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const toText = (date: Date) => date.toISOString().slice(0, 10);

export const today = (now = Date.now()) => dateInIndia(now);
export const addDays = (date: string, days: number) =>
  toText(new Date(toDate(date).getTime() + days * DAY_MS));

export const countNights = (checkIn: Date, checkOut: Date) =>
  Math.round((checkOut.getTime() - checkIn.getTime()) / DAY_MS);

/** Every night of a stay, earliest first. The day of leaving is not one of them. */
export const nightsOf = (checkIn: Date, checkOut: Date) =>
  Array.from(
    { length: countNights(checkIn, checkOut) },
    (_, index) => new Date(checkIn.getTime() + index * DAY_MS),
  );

/** Whether guests can book these dates now. */
export function canStay(checkIn: string, checkOut: string, now = Date.now()) {
  const nights = countNights(toDate(checkIn), toDate(checkOut));
  return (
    checkIn >= today(now) &&
    checkOut <= addDays(today(now), DAYS_AHEAD) &&
    nights >= 1 &&
    nights <= MAX_NIGHTS
  );
}
