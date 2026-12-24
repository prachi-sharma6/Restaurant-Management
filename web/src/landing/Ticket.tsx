import type { ReactNode } from 'react';
import { formatPrice } from '../menu/menu';
import type { ThaliDish } from './dishes';

/** The order as printed paper. The same ticket appears at every stop of the page. */
export function Ticket({
  title,
  note,
  dishes,
  withPrices = false,
  children,
}: {
  title: string;
  note: string;
  dishes: ThaliDish[];
  withPrices?: boolean;
  children?: ReactNode;
}) {
  const total = dishes.reduce((sum, dish) => sum + dish.pricePaise, 0);
  return (
    <div className="text-ink drop-shadow-xl">
      <div className="rounded-t-lg bg-surface px-5 pt-5 pb-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-display text-3xl font-bold">{title}</span>
          <span className="text-muted">{note}</span>
        </p>
        <ul className="mt-3 min-h-32 border-t-2 border-dashed border-line pt-3 text-lg">
          {dishes.map(({ name, pricePaise }) => (
            <li key={name} className="ticket-line flex justify-between gap-4 py-0.5">
              <span>
                <b className="mr-2">1 ×</b>
                {name}
              </span>
              {withPrices && (
                <span className="tabular-nums">{formatPrice(pricePaise)}</span>
              )}
            </li>
          ))}
          {dishes.length === 0 && (
            <li className="text-muted">Nothing here yet. Tap a dish on the thali.</li>
          )}
        </ul>
        {withPrices && (
          <p className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-xl font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatPrice(total)}</span>
          </p>
        )}
        {children}
      </div>
      <div className="ticket-edge" />
    </div>
  );
}
