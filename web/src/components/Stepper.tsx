import { MAX_QUANTITY } from '../guest/useCart';
import type { Dish } from '../menu/menu';

export interface StepperProps {
  dish: Dish;
  quantity: number;
  onChange: (quantity: number) => void;
}

export function Stepper({ dish, quantity, onChange }: StepperProps) {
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
