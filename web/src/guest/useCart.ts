import { useCallback, useState } from 'react';

interface Cart {
  /** How many of each dish, by dish id. */
  quantities: Record<string, number>;
  note: string;
  /** The last order that was sent. The same order keeps its key, so a retry is saved once. */
  sent?: { order: string; key: string };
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

  const clear = () => update({ quantities: {}, note: '', sent: undefined });

  return {
    quantities: cart.quantities,
    note: cart.note,
    setNote: (note: string) => update({ note }),
    setQuantity,
    keyFor,
    clear,
  };
}

/** crypto.randomUUID needs HTTPS, which a phone on the local network does not have. */
function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
