export const AMENITIES = {
  BREAKFAST: 'Breakfast included',
  WIFI: 'Free Wi-Fi',
  AIR_CONDITIONING: 'Air conditioning',
  BALCONY: 'Balcony',
  VIEW: 'View',
  BATHTUB: 'Bathtub',
  WORKSPACE: 'Desk',
  PARKING: 'Free parking',
};
export type Amenity = keyof typeof AMENITIES;

export interface Place {
  name: string;
  slug: string;
  city: string;
}

export interface FreeRoom {
  id: string;
  name: string;
  description: string;
  beds: string;
  sleeps: number;
  pricePaise: number;
  totalPaise: number;
  amenities: Amenity[];
  roomsLeft: number;
  place: Place;
}

/** Hotel days are plain dates such as "2027-01-31", the same in every time zone. */
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const DAY_MS = 86_400_000;

export const addDays = (date: string, days: number) =>
  new Date(toTime(date) + days * DAY_MS).toISOString().slice(0, 10);
export const countNights = (checkIn: string, checkOut: string) =>
  Math.round((toTime(checkOut) - toTime(checkIn)) / DAY_MS);

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options });
  return (date: string) => format.format(toTime(date));
};
export const formatDate = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
export const formatWeekday = formatter({ weekday: 'short' });
export const formatDayNumber = formatter({ day: 'numeric' });

export const nightsText = (nights: number) =>
  nights === 1 ? '1 night' : `${nights} nights`;
export const guestsText = (guests: number) =>
  guests === 1 ? '1 guest' : `${guests} guests`;
export const placeText = ({ name, city }: Place) => (city ? `${name}, ${city}` : name);
