/** Restaurants work in Indian time, wherever the guest's phone thinks it is. */
const timeZone = 'Asia/Kolkata';
const time = new Intl.DateTimeFormat('en-IN', {
  timeZone,
  hour: 'numeric',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('en-IN', {
  timeZone,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));
export const peopleText = (people: number) =>
  people === 1 ? '1 person' : `${people} people`;
