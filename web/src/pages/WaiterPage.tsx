import { useState } from 'react';
import { Link } from 'react-router';
import { type BillAmounts, PAYMENTS } from '../billing/billing';
import { BillLines } from '../billing/BillLines';
import { DiscountForm } from '../billing/DiscountForm';
import { Dialog } from '../components/Dialog';
import { dangerButton, primaryButton, quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useNow } from '../lib/useNow';
import { formatPrice } from '../menu/menu';
import { minutesSince, type Order, type OrderStatus } from '../orders/orders';
import { formatTime, peopleText } from '../reservations/format';
import { TakeOrderDialog } from '../orders/TakeOrderDialog';
import { useAction } from '../orders/useAction';

interface Bill extends BillAmounts {
  id: string;
  orders: Order[];
  discountReason: string;
}
interface Table {
  id: string;
  label: string;
  seats: number;
  bill: Bill | null;
  /** Guests who are expected today, or sitting here now. */
  reservations: { id: string; guestName: string; people: number; startsAt: string }[];
}

const STATUS: Record<OrderStatus, string> = {
  NEW: 'Waiting for the kitchen',
  PREPARING: 'Cooking',
  READY: 'Ready to serve',
  SERVED: 'Served',
  CANCELLED: 'Cancelled',
};

const isFinished = ({ status }: Order) => status === 'SERVED' || status === 'CANCELLED';

function OrderRow({ order, now, change }: { order: Order; now: number; change: Change }) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const isReady = order.status === 'READY';

  const setStatus = (status: OrderStatus) =>
    run(() =>
      change(() =>
        api(`/waiter/orders/${order.id}`, { method: 'PATCH', json: { status } }),
      ),
    );

  return (
    <li className={`px-5 py-4 ${isReady ? 'bg-saffron-soft' : ''}`}>
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="font-semibold">{STATUS[order.status]}</span>
        {!isFinished(order) && (
          <span className="text-muted tabular-nums">
            {minutesSince(order.createdAt, now)} min
          </span>
        )}
      </p>
      <ul className={`mt-1 ${order.status === 'CANCELLED' ? 'line-through' : ''}`}>
        {order.items.map((item) => (
          <li key={item.id} className="break-words">
            {item.quantity} × {item.name}
          </li>
        ))}
      </ul>
      {order.note && <p className="mt-1 break-words text-muted">Note: {order.note}</p>}
      {error && (
        <p role="alert" className="mt-2 text-chili">
          {error}
        </p>
      )}
      {!isFinished(order) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {isReady && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setStatus('SERVED')}
              className={primaryButton}
            >
              Mark as served
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => (confirming ? setStatus('CANCELLED') : setConfirming(true))}
            className={dangerButton}
          >
            {confirming ? 'Yes, cancel this order' : 'Cancel order'}
          </button>
        </div>
      )}
    </li>
  );
}

interface PaymentDialogProps {
  table: Table;
  bill: Bill;
  discountLimit: number;
  change: Change;
  onPaid: () => void;
  onClose: () => void;
}

function PaymentDialog({
  table,
  bill,
  discountLimit,
  change,
  onPaid,
  onClose,
}: PaymentDialogProps) {
  const { busy, error, run } = useAction();
  const [method, setMethod] = useState('');
  const [discounting, setDiscounting] = useState(false);
  const isFree = bill.totalPaise === 0;
  const items = bill.orders
    .filter(({ status }) => status === 'SERVED')
    .flatMap((order) => order.items);

  const close = () =>
    run(async () => {
      const json = {
        totalPaise: bill.totalPaise,
        paymentMethod: isFree ? null : method,
      };
      await change(() => api(`/waiter/bills/${bill.id}/close`, { method: 'POST', json }));
      onClose();
      if (items.length > 0) onPaid();
    });

  return (
    <Dialog title={`Bill for ${table.label}`} busy={busy} onClose={onClose}>
      <ul className="mt-5 text-lg">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between gap-4 py-1">
            <span className="min-w-0 break-words">
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums">
              {formatPrice(item.quantity * item.pricePaise)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 border-t border-line pt-3">
        <BillLines bill={bill} />
      </div>
      {items.length > 0 &&
        discountLimit > 0 &&
        (discounting ? (
          <DiscountForm
            bill={bill}
            limit={discountLimit}
            change={change}
            onSaved={() => setDiscounting(false)}
          />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setDiscounting(true)}
            className={`${quietButton} mt-4`}
          >
            {bill.discountPercent > 0 ? 'Change the discount' : 'Give a discount'}
          </button>
        ))}
      {!isFree && (
        <fieldset className="mt-5">
          <legend className="font-semibold">Paid by</legend>
          <div className="mt-1.5 flex flex-wrap gap-x-6">
            {Object.entries(PAYMENTS).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-2.5 text-lg">
                <input
                  type="radio"
                  name="method"
                  checked={method === value}
                  onChange={() => setMethod(value)}
                  className="size-5 accent-leaf"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="mt-5 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || (!isFree && !method)}
          onClick={close}
          className={primaryButton}
        >
          {isFree ? 'Close bill' : 'Payment received'}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className={quietButton}>
          Back
        </button>
      </div>
    </Dialog>
  );
}

interface FloorData {
  tables: Table[];
  /** The most a waiter may take off a bill, in percent. */
  discountLimit: number;
}

function Floor({ tables, discountLimit, change }: FloorData & { change: Change }) {
  const now = useNow();
  const [payingId, setPayingId] = useState('');
  const [orderingId, setOrderingId] = useState('');
  const [paid, setPaid] = useState<{ billId: string; label: string } | null>(null);
  const ordering = tables.find(({ id }) => id === orderingId);
  const paying = tables.find(({ id }) => id === payingId);

  if (tables.length === 0) {
    return <p className="text-lg text-muted">Your restaurant has no tables yet.</p>;
  }
  return (
    <>
      <ul className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((table) => (
          <li
            key={table.id}
            className="overflow-hidden rounded-xl border border-line bg-surface"
          >
            <div className="flex items-baseline justify-between gap-4 px-5 py-4">
              <h2 className="min-w-0 font-display text-3xl font-bold break-words text-leaf">
                {table.label}
              </h2>
              <p className="shrink-0 text-muted">
                {table.bill
                  ? formatPrice(table.bill.totalPaise)
                  : `Free, ${table.seats} ${table.seats === 1 ? 'seat' : 'seats'}`}
              </p>
            </div>
            {table.reservations.length > 0 && (
              <ul className="border-t border-line px-5 py-3">
                {table.reservations.map((reservation) => (
                  <li key={reservation.id} className="break-words">
                    <span className="font-semibold">
                      Reserved {formatTime(reservation.startsAt)}
                    </span>{' '}
                    {reservation.guestName}, {peopleText(reservation.people)}
                  </li>
                ))}
              </ul>
            )}
            {table.bill && (
              <>
                <ul className="divide-y divide-line border-y border-line">
                  {table.bill.orders.map((order) => (
                    <OrderRow key={order.id} order={order} now={now} change={change} />
                  ))}
                </ul>
                <div className="p-5">
                  {table.bill.orders.every(isFinished) ? (
                    <button
                      type="button"
                      onClick={() => setPayingId(table.id)}
                      aria-label={`Bill and payment for ${table.label}`}
                      className={quietButton}
                    >
                      Bill and payment
                    </button>
                  ) : (
                    <p className="text-muted">
                      The bill opens when everything is served.
                    </p>
                  )}
                </div>
              </>
            )}
            <div className="border-t border-line p-5">
              <button
                type="button"
                onClick={() => setOrderingId(table.id)}
                aria-label={`Take an order for ${table.label}`}
                className={quietButton}
              >
                Take an order
              </button>
            </div>
          </li>
        ))}
      </ul>
      {ordering && (
        <TakeOrderDialog
          table={ordering}
          change={change}
          onClose={() => setOrderingId('')}
        />
      )}
      {paying?.bill && (
        <PaymentDialog
          table={paying}
          bill={paying.bill}
          discountLimit={discountLimit}
          change={change}
          onPaid={() => setPaid({ billId: paying.bill!.id, label: paying.label })}
          onClose={() => setPayingId('')}
        />
      )}
      {paid && (
        <Dialog
          title={`${paid.label} is paid`}
          busy={false}
          onClose={() => setPaid(null)}
        >
          <p className="mt-3 text-lg">The table is free for the next guests.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={`/receipt/${paid.billId}`}
              className={`${primaryButton} inline-flex items-center`}
            >
              Show the receipt
            </Link>
            <button type="button" onClick={() => setPaid(null)} className={quietButton}>
              No receipt
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function WaiterPage() {
  return (
    <Workspace<FloorData> path="/workspaces/waiter" live="/live" title="Tables">
      {(data, change) => <Floor {...data} change={change} />}
    </Workspace>
  );
}
