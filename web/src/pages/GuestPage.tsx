import { useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from '../components/Dialog';
import { DietMark } from '../components/DietMark';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { MAX_QUANTITY, useCart } from '../guest/useCart';
import { api } from '../lib/api';
import { type Change, useLoaded } from '../lib/useLoaded';
import { type Category, type Dish, formatPrice } from '../menu/menu';
import type { Order, OrderStatus } from '../orders/orders';
import { useAction } from '../orders/useAction';

interface GuestData {
  restaurant: string;
  table: string;
  categories: Category[];
  orders: Order[];
  totalPaise: number;
}

const STATUS: Record<OrderStatus, string> = {
  NEW: 'Sent to the kitchen',
  PREPARING: 'Being cooked',
  READY: 'On its way to you',
  SERVED: 'Served',
  CANCELLED: 'Cancelled',
};

interface StepperProps {
  dish: Dish;
  quantity: number;
  onChange: (quantity: number) => void;
}

function Stepper({ dish, quantity, onChange }: StepperProps) {
  if (quantity === 0) {
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        aria-label={`Add ${dish.name}`}
        className="min-h-11 min-w-28 rounded-lg border-2 border-leaf px-5 font-bold text-leaf hover:bg-leaf-soft"
      >
        Add
      </button>
    );
  }
  const step = 'size-11 text-2xl leading-none font-bold disabled:opacity-40';
  return (
    <div className="flex min-w-28 items-center justify-between rounded-lg bg-leaf text-white">
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        aria-label={`One less ${dish.name}`}
        className={step}
      >
        −
      </button>
      <span aria-live="polite" className="text-lg font-bold tabular-nums">
        {quantity}
      </span>
      <button
        type="button"
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => onChange(quantity + 1)}
        aria-label={`One more ${dish.name}`}
        className={step}
      >
        +
      </button>
    </div>
  );
}

function DishCard({ dish, token, ...stepper }: StepperProps & { token: string }) {
  return (
    <li className="flex gap-4 border-t border-line py-5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <h3 className="flex items-start gap-2.5 text-xl font-semibold">
          <span className="mt-1 flex">
            <DietMark diet={dish.diet} />
          </span>
          <span className="min-w-0 break-words">{dish.name}</span>
        </h3>
        {dish.description && (
          <p className="mt-1 break-words text-muted">{dish.description}</p>
        )}
        <p className="mt-2 text-lg font-semibold tabular-nums">
          {formatPrice(dish.pricePaise)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-center justify-center gap-3">
        {dish.photoId && (
          <img
            src={`/api/guest/${token}/photos/${dish.photoId}`}
            alt=""
            loading="lazy"
            className={`size-28 rounded-xl object-cover ${dish.isAvailable ? '' : 'grayscale'}`}
          />
        )}
        {dish.isAvailable ? (
          <Stepper dish={dish} {...stepper} />
        ) : (
          <span className="min-w-28 text-center font-semibold text-muted">Sold out</span>
        )}
      </div>
    </li>
  );
}

function PlacedOrders({ orders, totalPaise }: { orders: Order[]; totalPaise: number }) {
  return (
    <section aria-labelledby="orders-title" className="mb-10">
      <div className="rounded-t-xl bg-surface p-5">
        <h2 id="orders-title" className="font-display text-2xl font-bold">
          Your orders
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {orders.map((order) => (
            <li key={order.id} className="py-3">
              <p
                className={`font-semibold ${order.status === 'READY' ? 'text-leaf' : ''}`}
              >
                {STATUS[order.status]}
              </p>
              <p
                className={`text-muted ${order.status === 'CANCELLED' ? 'line-through' : ''}`}
              >
                {order.items
                  .map(({ quantity, name }) => `${quantity} × ${name}`)
                  .join(', ')}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t-2 border-ink pt-3 text-xl font-bold">
          Total <span className="tabular-nums">{formatPrice(totalPaise)}</span>
        </p>
        <p className="mt-1 text-muted">Ask a waiter when you want to pay.</p>
      </div>
      <div aria-hidden className="ticket-edge" />
    </section>
  );
}

interface MenuProps {
  token: string;
  data: GuestData;
  change: Change;
}

function GuestMenu({ token, data, change }: MenuProps) {
  const cart = useCart(token);
  const { busy, error, run } = useAction();
  const [reviewing, setReviewing] = useState(false);
  const [justSent, setJustSent] = useState(false);

  const chosen = data.categories
    .flatMap(({ dishes }) => dishes)
    .filter(({ id }) => cart.quantities[id]);
  const lines = chosen.filter((dish) => dish.isAvailable);
  const soldOut = chosen.filter((dish) => !dish.isAvailable);
  const count = lines.reduce((sum, { id }) => sum + cart.quantities[id]!, 0);
  const totalPaise = lines.reduce(
    (sum, dish) => sum + dish.pricePaise * cart.quantities[dish.id]!,
    0,
  );

  const send = () =>
    run(async () => {
      const order = {
        note: cart.note,
        totalPaise,
        items: lines.map(({ id }) => ({ dishId: id, quantity: cart.quantities[id]! })),
      };
      const clientKey = cart.keyFor(JSON.stringify(order));
      await change(() =>
        api(`/guest/${token}/orders`, { method: 'POST', json: { ...order, clientKey } }),
      );
      cart.clear();
      setReviewing(false);
      setJustSent(true);
      window.scrollTo({ top: 0 });
    });

  const stepperFor = (dish: Dish) => ({
    dish,
    quantity: cart.quantities[dish.id] ?? 0,
    onChange: (quantity: number) => {
      setJustSent(false);
      cart.setQuantity(dish.id, quantity);
    },
  });

  return (
    <div className={count > 0 ? 'pb-28' : 'pb-10'}>
      <header className="bg-leaf px-5 pt-8 pb-7 text-white">
        <div className="mx-auto max-w-2xl">
          <p className="text-lg text-white/85">Table {data.table}</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance break-words">
            {data.restaurant}
          </h1>
        </div>
      </header>

      {data.categories.length > 0 && (
        <nav
          aria-label="Menu"
          className="sticky top-0 z-10 border-b border-line bg-surface"
        >
          <div className="mx-auto flex max-w-2xl gap-6 overflow-x-auto px-5">
            {data.categories.map(({ id, name }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex min-h-13 shrink-0 items-center text-lg font-semibold hover:text-leaf"
              >
                {name}
              </a>
            ))}
          </div>
        </nav>
      )}

      <main className="mx-auto max-w-2xl px-5 pt-7">
        {justSent && data.orders.at(-1)?.status === 'NEW' && (
          <p
            role="status"
            className="mb-6 rounded-lg bg-leaf-soft p-4 text-lg font-semibold text-leaf"
          >
            Your order is with the kitchen.
          </p>
        )}
        {data.orders.length > 0 && (
          <PlacedOrders orders={data.orders} totalPaise={data.totalPaise} />
        )}
        {data.categories.length === 0 && <p className="text-lg">The menu is empty.</p>}
        {data.categories.map(({ id, name, dishes }) => (
          <section key={id} id={id} aria-label={name} className="mb-9 scroll-mt-20">
            <h2 className="font-display text-3xl font-bold tracking-tight">{name}</h2>
            <ul>
              {dishes.map((dish) => (
                <DishCard key={dish.id} token={token} {...stepperFor(dish)} />
              ))}
            </ul>
          </section>
        ))}
      </main>

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface p-4">
          <button
            type="button"
            onClick={() => setReviewing(true)}
            className="mx-auto flex min-h-14 w-full max-w-2xl items-center justify-between gap-4 rounded-xl bg-saffron px-6 text-lg font-bold hover:bg-saffron/85"
          >
            <span>
              View order ({count} {count === 1 ? 'dish' : 'dishes'})
            </span>
            <span className="tabular-nums">{formatPrice(totalPaise)}</span>
          </button>
        </div>
      )}

      {reviewing && (
        <Dialog title="Your order" busy={busy} onClose={() => setReviewing(false)}>
          {soldOut.length > 0 && (
            <p role="status" className="mt-4 rounded-lg bg-saffron-soft p-4">
              Sold out and not included: {soldOut.map(({ name }) => name).join(', ')}
            </p>
          )}
          <ul className="mt-3 divide-y divide-line">
            {lines.map((dish) => (
              <li key={dish.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-lg font-semibold break-words">{dish.name}</p>
                  <p className="text-muted tabular-nums">
                    {formatPrice(dish.pricePaise * cart.quantities[dish.id]!)}
                  </p>
                </div>
                <div className="shrink-0">
                  <Stepper {...stepperFor(dish)} />
                </div>
              </li>
            ))}
          </ul>
          {lines.length === 0 && <p className="py-3 text-lg">Nothing chosen yet.</p>}
          <label className="mt-3 block font-semibold">
            Note for the kitchen (optional)
            <input
              value={cart.note}
              maxLength={200}
              onChange={(event) => cart.setNote(event.target.value)}
              className={inputStyle}
            />
          </label>
          <p className="mt-5 flex justify-between text-2xl font-bold">
            Total <span className="tabular-nums">{formatPrice(totalPaise)}</span>
          </p>
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || lines.length === 0}
              onClick={send}
              className={primaryButton}
            >
              {busy ? 'Sending…' : 'Send to the kitchen'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setReviewing(false)}
              className={quietButton}
            >
              Back to the menu
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** What guests see after scanning the code on their table. They need no account. */
export function GuestPage() {
  const { token = '' } = useParams();
  const path = `/guest/${encodeURIComponent(token)}`;
  const { state, retry, change } = useLoaded<GuestData>(path, { live: `${path}/live` });

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'failed') {
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <LoadFailed message={state.message} onRetry={retry} />
      </main>
    );
  }
  return (
    <>
      {state.offline && (
        <p role="alert" className="bg-saffron px-5 py-3 text-center font-semibold">
          No connection. This may be out of date.
        </p>
      )}
      <GuestMenu token={token} data={state.data} change={change} />
    </>
  );
}
