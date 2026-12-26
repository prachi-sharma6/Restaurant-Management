import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import type { BillAmounts } from '../billing/billing';
import { BillLines } from '../billing/BillLines';
import { Dialog } from '../components/Dialog';
import { type StepperProps, Stepper } from '../components/Stepper';
import { DietMark } from '../components/DietMark';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { type Advice, AskMenu } from '../guest/AskMenu';
import { PaymentResult, PayOnline } from '../guest/OnlinePayment';
import { useCart } from '../guest/useCart';
import { api } from '../lib/api';
import { DishPicture } from '../menu/DishPicture';
import { type Change, useLoaded } from '../lib/useLoaded';
import { type Category, type Dish, formatPrice } from '../menu/menu';
import { searchByName } from '../menu/search';
import type { Order, OrderStatus } from '../orders/orders';
import { useAction } from '../orders/useAction';
import { ReviewForm } from '../reviews/ReviewForm';

interface GuestData extends BillAmounts {
  restaurant: string;
  slug: string;
  /** The table's or room's name. */
  table: string;
  isRoom: boolean;
  /** When these guests asked for a waiter who has not answered yet. */
  calledAt: string | null;
  /** Ids of the dishes guests order most. */
  popular: string[];
  categories: Category[];
  orders: Order[];
  canPayOnline: boolean;
  /** Already paid through the payment page, for example before a last order. */
  paidOnlinePaise: number;
}

const STATUS: Record<OrderStatus, string> = {
  NEW: 'Sent to the kitchen',
  PREPARING: 'Being cooked',
  READY: 'On its way to you',
  SERVED: 'Served',
  CANCELLED: 'Cancelled',
};

function CallWaiter({ token, data, change }: MenuProps) {
  const { busy, error, run } = useAction();
  return (
    <div className="mt-5">
      {data.calledAt ? (
        <p role="status" className="flex min-h-11 items-center text-lg font-semibold">
          We’ve told a waiter. Someone will come to your {data.isRoom ? 'room' : 'table'}.
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() => change(() => api(`/guest/${token}/call`, { method: 'POST' })))
          }
          className="min-h-11 rounded-lg border-2 border-white px-5 font-bold hover:bg-white hover:text-leaf disabled:opacity-60"
        >
          {busy ? 'Calling…' : 'Call a waiter'}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

interface DishCardProps extends StepperProps {
  token: string;
  isPopular: boolean;
}

function DishCard({ dish, token, isPopular, ...stepper }: DishCardProps) {
  return (
    <li className="flex gap-4 border-t border-line py-5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <h3 className="flex items-start gap-2.5 text-xl font-semibold">
          <span className="mt-1 flex">
            <DietMark diet={dish.diet} />
          </span>
          <span className="min-w-0 break-words">{dish.name}</span>
        </h3>
        {isPopular && (
          <p className="mt-1.5 inline-block rounded-md bg-saffron-soft px-2 py-0.5 text-sm font-bold">
            Most ordered
          </p>
        )}
        {dish.description && (
          <p className="mt-1 break-words text-muted">{dish.description}</p>
        )}
        <p className="mt-2 text-lg font-semibold tabular-nums">
          {formatPrice(dish.pricePaise)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-center justify-center gap-3">
        {dish.photoId ? (
          <img
            src={`/api/guest/${token}/photos/${dish.photoId}`}
            alt=""
            loading="lazy"
            className={`size-28 rounded-xl object-cover ${dish.isAvailable ? '' : 'grayscale'}`}
          />
        ) : (
          <DishPicture
            name={dish.name}
            className={`size-20 ${dish.isAvailable ? '' : 'grayscale'}`}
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

function PlacedOrders({ token, data }: { token: string; data: GuestData }) {
  const leftPaise = data.totalPaise - data.paidOnlinePaise;
  const isAllServed = data.orders.every(
    ({ status }) => status === 'SERVED' || status === 'CANCELLED',
  );
  return (
    <section aria-labelledby="orders-title" className="mb-10">
      <div className="rounded-t-xl bg-surface p-5">
        <h2 id="orders-title" className="font-display text-2xl font-bold">
          Your orders
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {data.orders.map((order) => (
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
        <div className="mt-2 border-t border-line pt-3">
          <BillLines bill={data} />
        </div>
        {data.paidOnlinePaise > 0 && (
          <p className="mt-2 text-lg font-semibold">
            Paid online: {formatPrice(data.paidOnlinePaise)}
          </p>
        )}
        {data.canPayOnline && isAllServed && leftPaise > 0 && (
          <PayOnline token={token} leftPaise={leftPaise} />
        )}
        <p className="mt-2 text-muted">
          {data.isRoom
            ? 'Your orders stay on one bill. Pay when it suits you, before you leave.'
            : 'Ask a waiter when you want to pay.'}
        </p>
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
  const paymentId = useSearchParams()[0].get('payment');
  // Remembered while the page is open, so the thank you stays after the key is forgotten.
  const [visitKey, setVisitKey] = useState(cart.placedKey);
  const { busy, error, run } = useAction();
  const [reviewing, setReviewing] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [typed, setTyped] = useState('');
  const [advice, setAdvice] = useState<Advice | null>(null);

  const allDishes = data.categories.flatMap(({ dishes }) => dishes);
  const isSearching = typed.trim() !== '';
  const isAdvised = !isSearching && advice !== null;
  const isFiltered = isSearching || isAdvised;
  const found = isSearching
    ? searchByName(typed, allDishes)
    : (advice?.dishIds.flatMap((id) => allDishes.find((dish) => dish.id === id) ?? []) ??
      []);
  const chosen = allDishes.filter(({ id }) => cart.quantities[id]);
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
      cart.clear(clientKey);
      setVisitKey(clientKey);
      setReviewing(false);
      setTyped('');
      setAdvice(null);
      setJustSent(true);
      window.scrollTo({ top: 0 });
    });

  const isPopular = (dish: Dish) => data.popular.includes(dish.id);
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
      <header className="bg-leaf px-5 pt-8 pb-7 text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-2xl">
          <p className="text-lg text-white/85">
            {data.isRoom ? data.table : `Table ${data.table}`}
          </p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance break-words">
            {data.restaurant}
          </h1>
          <CallWaiter token={token} data={data} change={change} />
        </div>
      </header>

      {data.categories.length > 0 && (
        <div className="sticky top-0 z-10 border-b border-line bg-surface">
          <div role="search" className="mx-auto max-w-2xl px-5 pt-3 pb-1">
            <input
              type="search"
              aria-label="Search dishes"
              placeholder="Search dishes, such as paneer"
              autoComplete="off"
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                // The best match is first, so it must not stay hidden above the screen.
                window.scrollTo({ top: 0 });
              }}
              className={inputStyle}
            />
          </div>
          {!isFiltered && (
            <nav
              aria-label="Menu"
              className="mx-auto flex max-w-2xl gap-6 overflow-x-auto px-5"
            >
              {data.categories.map(({ id, name }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="flex min-h-13 shrink-0 items-center text-lg font-semibold hover:text-leaf"
                >
                  {name}
                </a>
              ))}
            </nav>
          )}
        </div>
      )}

      <main className="mx-auto max-w-2xl px-5 pt-7">
        {paymentId && <PaymentResult token={token} id={paymentId} change={change} />}
        {visitKey && data.orders.length === 0 && (
          <ReviewForm
            key={visitKey}
            title="How was it?"
            send={async (review) => {
              const json = { ...review, orderKey: visitKey };
              await api(`/guest/${token}/review`, { method: 'POST', json });
              cart.forgetVisit();
            }}
          />
        )}
        {justSent && data.orders.at(-1)?.status === 'NEW' && (
          <p
            role="status"
            className="mb-6 rounded-lg bg-leaf-soft p-4 text-lg font-semibold text-leaf"
          >
            Your order is with the kitchen.
          </p>
        )}
        {!isFiltered && data.orders.length > 0 && (
          <PlacedOrders token={token} data={data} />
        )}
        {data.categories.length === 0 && <p className="text-lg">The menu is empty.</p>}
        {!isFiltered && data.categories.length > 0 && (
          <AskMenu
            token={token}
            onAdvice={(answer) => {
              setAdvice(answer);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {isFiltered && (
          <section aria-label="Dishes found" className="mb-9">
            {isAdvised && (
              <div role="status">
                <p className="text-xl font-semibold break-words">{advice.reply}</p>
                <p className="mt-1 text-muted">
                  {advice.source === 'ai'
                    ? 'Suggested by AI, which can be wrong. A waiter knows best.'
                    : 'Matched with the words on our menu.'}
                </p>
              </div>
            )}
            <p role="status" hidden={isAdvised} className="text-lg text-muted">
              {found.length === 0
                ? 'No dish matches this. Try a shorter word.'
                : `${found.length} ${found.length === 1 ? 'dish' : 'dishes'} found`}
            </p>
            <ul>
              {found.map((dish) => (
                <DishCard
                  key={dish.id}
                  token={token}
                  isPopular={isPopular(dish)}
                  {...stepperFor(dish)}
                />
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                setTyped('');
                setAdvice(null);
              }}
              className={`${quietButton} mt-3`}
            >
              Show the whole menu
            </button>
          </section>
        )}
        {(isFiltered ? [] : data.categories).map(({ id, name, dishes }) => (
          <section key={id} id={id} aria-label={name} className="mb-9 scroll-mt-36">
            <h2 className="font-display text-3xl font-bold tracking-tight">{name}</h2>
            <ul>
              {dishes.map((dish) => (
                <DishCard
                  key={dish.id}
                  token={token}
                  isPopular={isPopular(dish)}
                  {...stepperFor(dish)}
                />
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
          {data.gstPercent > 0 && (
            <p className="mt-1 text-muted">
              {data.gstPercent}% GST is added on the bill.
            </p>
          )}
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
