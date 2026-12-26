import { useState } from 'react';
import { Link } from 'react-router';
import { type BillAmounts, PAYMENTS_BY_HAND } from '../billing/billing';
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
  /** Already paid by the guests, but not enough to close the bill. */
  paidOnlinePaise: number;
}
interface Place {
  id: string;
  label: string;
  /** When the guests asked for a waiter, until someone answers. */
  calledAt: string | null;
  bill: Bill | null;
}
interface Table extends Place {
  seats: number;
  /** Guests who are expected today, or sitting here now. */
  reservations: { id: string; guestName: string; people: number; startsAt: string }[];
}
/** A hotel guest who has ordered to the room or is calling. */
interface Room extends Place {
  guestName: string;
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

interface CallRowProps {
  place: Place;
  /** Where the API keeps calls from this kind of place. */
  kind: 'tables' | 'stays';
  now: number;
  change: Change;
}

function CallRow({ place, kind, now, change }: CallRowProps) {
  const { busy, error, run } = useAction();
  const waited = minutesSince(place.calledAt!, now);
  return (
    <div className="border-t border-line bg-chili px-5 py-4 text-white [&_:focus-visible]:outline-white">
      <p className="flex justify-between gap-4 text-lg font-bold">
        <span>Guests are calling</span>
        <span className="tabular-nums">{waited} min</span>
      </p>
      <button
        type="button"
        disabled={busy}
        aria-label={`I’m on my way to ${place.label}`}
        onClick={() =>
          run(() =>
            change(() => api(`/waiter/${kind}/${place.id}/answer`, { method: 'POST' })),
          )
        }
        className="mt-3 min-h-12 rounded-lg bg-white px-5 text-lg font-bold text-chili hover:bg-chili-soft disabled:opacity-60"
      >
        I’m on my way
      </button>
      {error && (
        <p role="alert" className="mt-2">
          {error}
        </p>
      )}
    </div>
  );
}

interface OpenOrdersProps {
  place: Place;
  now: number;
  change: Change;
  onPay: () => void;
}

function OpenOrders({ place, now, change, onPay }: OpenOrdersProps) {
  if (!place.bill) return null;
  const { orders } = place.bill;
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} now={now} change={change} />
        ))}
      </ul>
      <div className="p-5">
        {orders.every(isFinished) ? (
          <button
            type="button"
            onClick={onPay}
            aria-label={`Bill and payment for ${place.label}`}
            className={quietButton}
          >
            Bill and payment
          </button>
        ) : (
          <p className="text-muted">The bill opens when everything is served.</p>
        )}
      </div>
    </>
  );
}

interface PaymentDialogProps {
  place: Place;
  bill: Bill;
  discountLimit: number;
  change: Change;
  onPaid: () => void;
  onClose: () => void;
}

function PaymentDialog({
  place,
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
  const leftPaise = bill.totalPaise - bill.paidOnlinePaise;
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
    <Dialog title={`Bill for ${place.label}`} busy={busy} onClose={onClose}>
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
      {bill.paidOnlinePaise > 0 && (
        <p className="mt-5 rounded-lg bg-saffron-soft p-4 text-lg font-semibold">
          {formatPrice(bill.paidOnlinePaise)} is already paid online.{' '}
          {leftPaise > 0
            ? `Take only ${formatPrice(leftPaise)}.`
            : 'Take nothing more, and choose any way below.'}
        </p>
      )}
      {!isFree && (
        <fieldset className="mt-5">
          <legend className="font-semibold">Paid by</legend>
          <div className="mt-1.5 flex flex-wrap gap-x-6">
            {Object.entries(PAYMENTS_BY_HAND).map(([value, label]) => (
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
  rooms: Room[];
  /** The most a waiter may take off a bill, in percent. */
  discountLimit: number;
}

function Floor({ tables, rooms, discountLimit, change }: FloorData & { change: Change }) {
  const now = useNow();
  const [payingId, setPayingId] = useState('');
  const [orderingId, setOrderingId] = useState('');
  const [paid, setPaid] = useState<{
    billId: string;
    label: string;
    isRoom: boolean;
  } | null>(null);
  const ordering = tables.find(({ id }) => id === orderingId);
  const paying = [...tables, ...rooms].find(({ id }) => id === payingId);

  if (tables.length === 0 && rooms.length === 0) {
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
            {table.calledAt && (
              <CallRow place={table} kind="tables" now={now} change={change} />
            )}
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
            <OpenOrders
              place={table}
              now={now}
              change={change}
              onPay={() => setPayingId(table.id)}
            />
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
      {rooms.length > 0 && (
        <section aria-labelledby="room-service" className="mt-10">
          <h2
            id="room-service"
            className="font-display text-3xl font-bold tracking-tight"
          >
            Room service
          </h2>
          <ul className="mt-5 grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <li
                key={room.id}
                className="overflow-hidden rounded-xl border border-line bg-surface"
              >
                <div className="px-5 py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="min-w-0 font-display text-3xl font-bold break-words text-leaf">
                      {room.label}
                    </h3>
                    {room.bill && (
                      <p className="shrink-0 text-muted">
                        {formatPrice(room.bill.totalPaise)}
                      </p>
                    )}
                  </div>
                  <p className="break-words">{room.guestName}</p>
                </div>
                {room.calledAt && (
                  <CallRow place={room} kind="stays" now={now} change={change} />
                )}
                <OpenOrders
                  place={room}
                  now={now}
                  change={change}
                  onPay={() => setPayingId(room.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {ordering && (
        <TakeOrderDialog
          table={ordering}
          change={change}
          onClose={() => setOrderingId('')}
        />
      )}
      {paying?.bill && (
        <PaymentDialog
          place={paying}
          bill={paying.bill}
          discountLimit={discountLimit}
          change={change}
          onPaid={() =>
            setPaid({
              billId: paying.bill!.id,
              label: paying.label,
              isRoom: 'guestName' in paying,
            })
          }
          onClose={() => setPayingId('')}
        />
      )}
      {paid && (
        <Dialog
          title={`${paid.label} is paid`}
          busy={false}
          onClose={() => setPaid(null)}
        >
          <p className="mt-3 text-lg">
            {paid.isRoom
              ? 'The next order to this room starts a new bill.'
              : 'The table is free for the next guests.'}
          </p>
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
