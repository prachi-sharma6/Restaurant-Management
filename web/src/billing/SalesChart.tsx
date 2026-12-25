import { type KeyboardEvent, type PointerEvent, useState } from 'react';
import { formatPrice } from '../menu/menu';
import { addDays, countNights, formatDate } from '../rooms/rooms';
import { billsText } from './billing';

export interface DaySales {
  date: string;
  bills: number;
  totalPaise: number;
}
interface Bar extends DaySales {
  label: string;
  short: string;
}

/** Beyond this, days become too thin to point at, so months are shown instead. */
const MAX_DAILY = 62;

const month = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
});
const shortDay = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});

/** One bar for every day or month, including those without sales. */
export function toBars(days: DaySales[], from: string, to: string): Bar[] {
  const isDaily = countNights(from, to) < MAX_DAILY;
  const bars = new Map<string, Bar>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const key = isDaily ? date : date.slice(0, 7);
    if (bars.has(key)) continue;
    const time = new Date(date);
    const [label, short] = isDaily
      ? [formatDate(date), shortDay.format(time)]
      : [month.format(time), month.format(time)];
    bars.set(key, { date, label, short, bills: 0, totalPaise: 0 });
  }
  for (const { date, bills, totalPaise } of days) {
    const bar = bars.get(isDaily ? date : date.slice(0, 7));
    if (!bar) continue;
    bar.bills += bills;
    bar.totalPaise += totalPaise;
  }
  return [...bars.values()];
}

/** The next round number above the highest bar: 1, 2 or 5 with zeros. */
export function niceTop(highest: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(highest, 100_00)));
  return [1, 2, 5, 10].map((step) => step * power).find((top) => top >= highest)!;
}

/** Short amounts as they are said in India: ₹500, ₹20K, ₹1.5L. */
export function shortPrice(paise: number) {
  const rupees = paise / 100;
  if (rupees >= 1_00_000) return `₹${rupees / 1_00_000}L`;
  if (rupees >= 10_000) return `₹${rupees / 1000}K`;
  return formatPrice(paise);
}

interface SalesChartProps {
  days: DaySales[];
  from: string;
  to: string;
}

export function SalesChart({ days, from, to }: SalesChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const bars = toBars(days, from, to);
  const top = niceTop(Math.max(...bars.map(({ totalPaise }) => totalPaise)));
  const every = Math.ceil(bars.length / 5);
  const current = active === null ? undefined : bars[active];

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * bars.length);
    setActive(Math.min(Math.max(index, 0), bars.length - 1));
  };
  const move = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((index) =>
      index === null
        ? step > 0
          ? 0
          : bars.length - 1
        : Math.min(Math.max(index + step, 0), bars.length - 1),
    );
  };

  return (
    <div>
      <div className="flex gap-3">
        <div
          aria-hidden
          className="flex h-60 flex-col justify-between text-right text-sm text-muted tabular-nums"
        >
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="-my-2.5">
              {shortPrice(value)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            // One stop for the keyboard, where the arrow keys go from bar to bar.
            role="img"
            tabIndex={0}
            aria-label="Sales chart. Use the left and right arrow keys, or the table below."
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={() => setActive(null)}
            onKeyDown={move}
            onBlur={() => setActive(null)}
            className="relative h-60"
          >
            {[0, 50, 100].map((height) => (
              <span
                key={height}
                className="absolute inset-x-0 h-px bg-line"
                style={{ bottom: `${height}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end gap-0.5">
              {bars.map(({ date, totalPaise }, index) => (
                <span
                  key={date}
                  className={`flex h-full flex-1 items-end justify-center ${index === active ? 'bg-leaf-soft' : ''}`}
                >
                  <span
                    className="w-full max-w-6 rounded-t bg-chart"
                    style={{ height: `${(totalPaise / top) * 100}%` }}
                  />
                </span>
              ))}
            </div>
            {current && active !== null && (
              <div
                className="pointer-events-none absolute top-0 z-10 rounded-lg bg-ink px-3 py-2 text-sm whitespace-nowrap text-white"
                style={{
                  left: `${((active + 0.5) / bars.length) * 100}%`,
                  // Slides from its left edge to its right edge, so it never leaves the chart.
                  transform: `translateX(-${((active + 0.5) / bars.length) * 100}%)`,
                }}
              >
                <strong className="block text-base">
                  {formatPrice(current.totalPaise)}
                </strong>
                {current.label}, {billsText(current.bills)}
              </div>
            )}
          </div>
          <div aria-hidden className="mt-2 flex h-5 gap-0.5 text-sm text-muted">
            {bars.map(({ date, short }, index) => (
              <span key={date} className="relative flex-1">
                {index % every === 0 && (
                  <span
                    className={`absolute whitespace-nowrap ${bars.length > 8 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}
                  >
                    {short}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">
        {current &&
          `${current.label}: ${formatPrice(current.totalPaise)}, ${billsText(current.bills)}`}
      </p>
      <details className="mt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-leaf underline underline-offset-4">
          Show as a table
        </summary>
        <table className="mt-2 w-full max-w-md text-left">
          <thead>
            <tr className="border-b border-ink">
              <th className="py-2">Date</th>
              <th className="py-2 text-right">Bills</th>
              <th className="py-2 text-right">Sales</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {bars.map(({ date, label, bills, totalPaise }) => (
              <tr key={date} className="border-b border-line">
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right">{bills}</td>
                <td className="py-1.5 text-right">{formatPrice(totalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
