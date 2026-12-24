const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
export const SLOT_MS = 30 * MINUTE_MS;
const INDIA_OFFSET_MS = 5.5 * 60 * MINUTE_MS;

/** Every restaurant takes reservations at the same hours for now, for 90 minutes each. */
const FIRST_START = 12 * 60 * MINUTE_MS;
const LAST_START = 21 * 60 * MINUTE_MS;
export const VISIT_MS = 90 * MINUTE_MS;
export const DAYS_AHEAD = 30;

/** Midnight in India, wherever the server runs. India has no summer time. */
export const startOfDayInIndia = (now = Date.now()) =>
  new Date(Math.floor((now + INDIA_OFFSET_MS) / DAY_MS) * DAY_MS - INDIA_OFFSET_MS);

/** The date in India, for example "2027-01-31". */
export const dateInIndia = (time = Date.now()) =>
  new Date(time + INDIA_OFFSET_MS).toISOString().slice(0, 10);

export const lastDate = (now = Date.now()) => dateInIndia(now + DAYS_AHEAD * DAY_MS);

/** When a reservation can start on a date. Empty for the past and the far future. */
export function startsOn(date: string, now = Date.now()): Date[] {
  if (date < dateInIndia(now) || date > lastDate(now)) return [];
  const midnight = Date.parse(`${date}T00:00:00Z`) - INDIA_OFFSET_MS;
  const starts: Date[] = [];
  for (let start = FIRST_START; start <= LAST_START; start += SLOT_MS) {
    if (midnight + start > now) starts.push(new Date(midnight + start));
  }
  return starts;
}

export const canStartAt = (time: Date, now = Date.now()) =>
  startsOn(dateInIndia(time.getTime()), now).some(
    (start) => start.getTime() === time.getTime(),
  );

/** The half hours that a visit takes, earliest first. */
export const slotsFrom = (start: Date) =>
  Array.from(
    { length: VISIT_MS / SLOT_MS },
    (_, index) => new Date(start.getTime() + index * SLOT_MS),
  );
