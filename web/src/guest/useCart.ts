import { useCallback, useState } from 'react';
import { newKey } from '../lib/newKey';

interface Cart {
  /** How many of each dish, by dish id. */
  quantities: Record<string, number>;
  note: string;
  /** The last order that was sent. The same order keeps its key, so a retry is saved once. */
  sent?: { order: string; key: string };
  /** The key of an order the kitchen has. It proves the visit when writing a review. */
  placedKey?: string;
}

const EMPTY: Cart = { quantities: {}, note: '' };
export const MAX_QUANTITY = 20;

const read = (name: string): Cart => {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(name) ?? '{}') };
  } catch {
    return EMPTY;
  }
};
const write = (name: string, cart: Cart) => {
  try {
    sessionStorage.setItem(name, JSON.stringify(cart));
  } catch {
    // Private browsing can forbid this. The cart then lasts until the page is closed.
  }
};

/** The guest's choices, kept when the page is loaded again. */
export function useCart(token: string) {
  const name = `cart ${token}`;
  const [cart, setCart] = useState(() => read(name));

  const update = useCallback(
    (part: Partial<Cart>) =>
      setCart((last) => {
        const next = { ...last, ...part };
        write(name, next);
        return next;
      }),
    [name],
  );

  const setQuantity = (dishId: string, quantity: number) => {
    const limited = Math.max(0, Math.min(quantity, MAX_QUANTITY));
    update({ quantities: { ...cart.quantities, [dishId]: limited } });
  };

  const keyFor = (order: string) => {
    if (cart.sent?.order === order) return cart.sent.key;
    const key = newKey();
    update({ sent: { order, key } });
    return key;
  };

  const clear = (placedKey: string) =>
    update({ quantities: {}, note: '', sent: undefined, placedKey });
  const forgetVisit = () => update({ placedKey: undefined });

  return {
    quantities: cart.quantities,
    note: cart.note,
    setNote: (note: string) => update({ note }),
    setQuantity,
    keyFor,
    clear,
    placedKey: cart.placedKey,
    forgetVisit,
  };
}
