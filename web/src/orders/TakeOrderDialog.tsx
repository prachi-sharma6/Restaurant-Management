import { type KeyboardEvent, useRef, useState } from 'react';
import { Dialog } from '../components/Dialog';
import { DietMark } from '../components/DietMark';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { Stepper } from '../components/Stepper';
import { MAX_QUANTITY } from '../guest/useCart';
import { api } from '../lib/api';
import { newKey } from '../lib/newKey';
import { type Change, useLoaded } from '../lib/useLoaded';
import { type Category, type Dish, formatPrice } from '../menu/menu';
import { searchByName } from '../menu/search';
import { useAction } from './useAction';

interface TakeOrderDialogProps {
  table: { id: string; label: string };
  change: Change;
  onClose: () => void;
}

/** Staff type a few letters, press Enter, and the dish is on the order. */
export function TakeOrderDialog({ table, change, onClose }: TakeOrderDialogProps) {
  const { state, retry } = useLoaded<{ categories: Category[] }>('/order-menu');
  const { busy, error, run } = useAction();
  const search = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [added, setAdded] = useState('');
  // The same order keeps its key, so a retry after a lost answer is saved once.
  const sent = useRef({ order: '', key: '' });

  const dishes =
    state.status === 'ready' ? state.data.categories.flatMap((all) => all.dishes) : [];
  const found = searchByName(typed, dishes).slice(0, 6);
  const lines = dishes.filter(({ id }) => quantities[id]);
  const totalPaise = lines.reduce(
    (sum, { id, pricePaise }) => sum + pricePaise * quantities[id]!,
    0,
  );

  const setQuantity = (id: string, quantity: number) =>
    setQuantities((now) => ({
      ...now,
      [id]: Math.max(0, Math.min(quantity, MAX_QUANTITY)),
    }));

  const add = ({ id, name }: Dish) => {
    setQuantity(id, (quantities[id] ?? 0) + 1);
    setAdded(name);
    setTyped('');
    search.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const first = found.find(({ isAvailable }) => isAvailable);
    if (first) add(first);
  };

  const send = () =>
    run(async () => {
      const order = {
        note,
        totalPaise,
        items: lines.map(({ id }) => ({ dishId: id, quantity: quantities[id]! })),
      };
      const text = JSON.stringify(order);
      if (sent.current.order !== text) sent.current = { order: text, key: newKey() };
      const json = { ...order, clientKey: sent.current.key };
      await change(() => api(`/tables/${table.id}/orders`, { method: 'POST', json }));
      onClose();
    });

  return (
    <Dialog title={`Order for ${table.label}`} busy={busy} onClose={onClose}>
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <div className="mt-6">
          <LoadFailed message={state.message} onRetry={retry} />
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <label className="mt-6 block font-semibold">
            Search the menu
            <input
              ref={search}
              type="search"
              value={typed}
              autoFocus
              autoComplete="off"
              placeholder="Type a dish, such as butter"
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={onKeyDown}
              className={inputStyle}
            />
          </label>
          <p role="status" className="sr-only">
            {added && `${added} added`}
          </p>
          {typed.trim() && found.length === 0 && (
            <p className="mt-3 text-lg text-muted">Nothing on your menu matches this.</p>
          )}
          {found.length > 0 && (
            <ul
              aria-label="Dishes found"
              className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface"
            >
              {found.map((dish) => (
                <li key={dish.id}>
                  <button
                    type="button"
                    disabled={!dish.isAvailable}
                    onClick={() => add(dish)}
                    className="flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-lg hover:bg-leaf-soft disabled:text-muted"
                  >
                    <DietMark diet={dish.diet} />
                    <span className="min-w-0 flex-1 font-semibold break-words">
                      {dish.name}
                    </span>
                    <span className="tabular-nums">
                      {dish.isAvailable ? formatPrice(dish.pricePaise) : 'Sold out'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {lines.length === 0 ? (
            <p className="mt-6 text-muted">Dishes you add appear here.</p>
          ) : (
            <>
              <ul aria-label="This order" className="mt-5 divide-y divide-line">
                {lines.map((dish) => (
                  <li
                    key={dish.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-lg font-semibold break-words">{dish.name}</p>
                      <p className="text-muted tabular-nums">
                        {formatPrice(dish.pricePaise * quantities[dish.id]!)}
                      </p>
                    </div>
                    <Stepper
                      dish={dish}
                      quantity={quantities[dish.id]!}
                      onChange={(quantity) => setQuantity(dish.id, quantity)}
                    />
                  </li>
                ))}
              </ul>
              <label className="mt-3 block font-semibold">
                Note for the kitchen (optional)
                <input
                  value={note}
                  maxLength={200}
                  onChange={(event) => setNote(event.target.value)}
                  className={inputStyle}
                />
              </label>
              <p className="mt-5 flex justify-between text-2xl font-bold">
                Total <span className="tabular-nums">{formatPrice(totalPaise)}</span>
              </p>
            </>
          )}
        </>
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
        <button type="button" disabled={busy} onClick={onClose} className={quietButton}>
          Back
        </button>
      </div>
    </Dialog>
  );
}
