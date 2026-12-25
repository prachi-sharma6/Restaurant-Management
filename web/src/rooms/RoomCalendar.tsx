import { useState } from 'react';
import { quietButton } from '../components/form';
import type { RoomType, Stay } from './hotel';
import {
  addDays,
  countNights,
  formatDate,
  formatDayNumber,
  formatWeekday,
} from './rooms';

const DAYS = 14;

/** Which rooms are taken on which nights, two weeks at a time. */
export function RoomCalendar({
  today,
  types,
  stays,
}: {
  today: string;
  types: RoomType[];
  stays: Stay[];
}) {
  const [start, setStart] = useState(today);
  const nights = Array.from({ length: DAYS }, (_, index) => addDays(start, index));
  const last = addDays(start, DAYS);
  const stayOn = (roomId: string, night: string) =>
    stays.find(
      (stay) => stay.roomId === roomId && stay.checkIn <= night && night < stay.checkOut,
    );

  return (
    <section aria-labelledby="calendar-title">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="calendar-title" className="mr-auto font-display text-2xl font-bold">
          {formatDate(start)} to {formatDate(addDays(start, DAYS - 1))}
        </h2>
        <button
          type="button"
          disabled={start <= today}
          onClick={() => setStart(addDays(start, -DAYS))}
          className={quietButton}
        >
          Earlier
        </button>
        <button
          type="button"
          onClick={() => setStart(addDays(start, DAYS))}
          className={quietButton}
        >
          Later
        </button>
      </div>
      <div
        role="region"
        aria-labelledby="calendar-title"
        // A scrolling area must be reachable with the keyboard.
        tabIndex={0}
        className="relative mt-4 overflow-x-auto rounded-xl border border-line bg-surface"
      >
        <table className="w-full min-w-3xl table-fixed text-center">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-20 bg-surface px-3 text-left">Room</th>
              {nights.map((night) => (
                <th
                  key={night}
                  scope="col"
                  className={`py-2 font-medium ${night === today ? 'bg-saffron-soft' : ''}`}
                >
                  <span className="block text-sm text-muted">{formatWeekday(night)}</span>
                  <span className="text-lg font-bold">{formatDayNumber(night)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {types
              .flatMap(({ rooms }) => rooms)
              .map((room) => (
                <tr key={room.id} className="border-t border-line">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-surface px-3 text-left font-bold break-words"
                  >
                    {room.label}
                  </th>
                  {nights.map((night, index) => {
                    const stay = stayOn(room.id, night);
                    if (!stay) {
                      return (
                        <td key={night} className="h-12">
                          <span className="sr-only">Free</span>
                        </td>
                      );
                    }
                    // One wide cell for the whole stay, starting on its first visible night.
                    if (index > 0 && stay.checkIn < night) return null;
                    const isCut = stay.checkIn < night;
                    const end = stay.checkOut < last ? stay.checkOut : last;
                    return (
                      <td
                        key={night}
                        colSpan={countNights(night, end)}
                        className="h-12 px-1"
                      >
                        <span
                          title={stay.guestName}
                          className={`block truncate rounded-lg bg-leaf px-2.5 py-1.5 text-left font-semibold text-white ${isCut ? 'rounded-l-none' : ''} ${stay.checkOut > last ? 'rounded-r-none' : ''}`}
                        >
                          {stay.guestName}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
