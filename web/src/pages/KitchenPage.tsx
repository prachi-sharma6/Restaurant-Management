import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useNow } from '../lib/useNow';
import { minutesSince, type Order } from '../orders/orders';
import { useAction } from '../orders/useAction';

type KitchenOrder = Order & { table: string; isRoom: boolean };

const COLUMNS = [
  { status: 'NEW', title: 'New', next: 'PREPARING', action: 'Start cooking' },
  { status: 'PREPARING', title: 'Cooking', next: 'READY', action: 'Ready to serve' },
  { status: 'READY', title: 'Waiting for a waiter', next: null, action: null },
] as const;

const waitingStyle = (minutes: number) => {
  if (minutes >= 20) return 'bg-chili text-white';
  if (minutes >= 10) return 'bg-saffron text-ink';
  return 'bg-leaf-soft text-leaf';
};

interface TicketProps {
  order: KitchenOrder;
  column: (typeof COLUMNS)[number];
  now: number;
  change: Change;
}

function Ticket({ order, column, now, change }: TicketProps) {
  const { busy, error, run } = useAction();
  const minutes = minutesSince(order.createdAt, now);

  const moveOn = () =>
    run(() =>
      change(() =>
        api(`/kitchen/orders/${order.id}`, {
          method: 'PATCH',
          json: { status: column.next },
        }),
      ),
    );

  return (
    <li>
      <article
        aria-label={`${order.isRoom ? '' : 'Table '}${order.table}, order ${order.number}`}
        className="rounded-t-lg bg-surface p-5 text-ink"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-3xl leading-none font-bold break-words">
            {order.table}
            <span className="ml-2.5 font-sans text-base font-normal text-muted">
              Order {order.number}
            </span>
          </h3>
          <span
            className={`shrink-0 rounded-md px-2.5 py-1 font-semibold tabular-nums ${waitingStyle(minutes)}`}
          >
            {minutes} min
          </span>
        </div>
        <ul className="mt-4 space-y-1.5 text-xl">
          {order.items.map((item) => (
            <li key={item.id} className="flex gap-3">
              <span className="min-w-8 font-bold tabular-nums">{item.quantity} ×</span>
              <span className="min-w-0 font-medium break-words">{item.name}</span>
            </li>
          ))}
        </ul>
        {order.note && (
          <p className="mt-4 rounded-md bg-saffron-soft px-3 py-2 text-lg font-semibold break-words">
            {order.note}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-chili">
            {error}
          </p>
        )}
        {column.action && (
          <button
            type="button"
            disabled={busy}
            onClick={moveOn}
            className="mt-5 min-h-14 w-full rounded-lg bg-leaf px-5 text-xl font-bold text-white hover:bg-leaf/90 disabled:cursor-wait disabled:opacity-60"
          >
            {column.action}
          </button>
        )}
      </article>
      <div aria-hidden className="ticket-edge" />
    </li>
  );
}

function Board({ orders, change }: { orders: KitchenOrder[]; change: Change }) {
  const now = useNow();
  return (
    <div className="grid items-start gap-8 lg:grid-cols-3">
      {COLUMNS.map((column) => {
        const tickets = orders.filter(({ status }) => status === column.status);
        return (
          <section key={column.status} aria-labelledby={column.status}>
            <h2
              id={column.status}
              className="mb-5 flex justify-between gap-3 border-b-2 border-saffron pb-2 font-display text-2xl font-bold"
            >
              {column.title}
              <span className="tabular-nums">{tickets.length}</span>
            </h2>
            {tickets.length === 0 ? (
              <p className="text-lg text-white/75">Nothing here.</p>
            ) : (
              <ul className="space-y-5">
                {tickets.map((order) => (
                  <Ticket
                    key={order.id}
                    order={order}
                    column={column}
                    now={now}
                    change={change}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function KitchenPage() {
  return (
    <Workspace<{ orders: KitchenOrder[] }>
      path="/workspaces/kitchen"
      live="/live"
      title="Orders"
      dark
    >
      {({ orders }, change) => <Board orders={orders} change={change} />}
    </Workspace>
  );
}
