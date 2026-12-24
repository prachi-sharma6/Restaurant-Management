import { useState } from 'react';
import { quietButton } from '../components/form';
import { api } from '../lib/api';
import type { Change } from '../lib/useWorkspace';
import { type Diet, DIETS, type Dish, formatPrice } from './menu';

const DIET_COLOURS: Record<Diet, string> = {
  VEG: 'text-[#1c7c3c]',
  EGG: 'text-[#b27a00]',
  NON_VEG: 'text-chili',
};

/** The square-and-dot mark used on food in India, always with its name for screen readers. */
function DietMark({ diet }: { diet: Diet }) {
  return (
    <span
      role="img"
      aria-label={DIETS[diet]}
      title={DIETS[diet]}
      className={`inline-grid size-4.5 shrink-0 place-items-center border-2 border-current ${DIET_COLOURS[diet]}`}
    >
      <span className="size-2 rounded-full bg-current" />
    </span>
  );
}

interface DishRowProps {
  dish: Dish;
  change: Change;
  onEdit: () => void;
  onError: (message: string) => void;
}

export function DishRow({ dish, change, onEdit, onError }: DishRowProps) {
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    onError('');
    try {
      const json = { isAvailable: !dish.isAvailable };
      await change(() => api(`/menu/dishes/${dish.id}`, { method: 'PATCH', json }));
    } catch (error) {
      onError(`${dish.name} was not changed. ${(error as Error).message}`);
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line py-4 first:border-t-0">
      {dish.photoId ? (
        <img
          src={`/api/menu/photos/${dish.photoId}`}
          alt=""
          loading="lazy"
          className="size-18 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="grid size-18 shrink-0 place-items-center rounded-lg bg-leaf-soft text-center text-sm text-leaf">
          No photo
        </span>
      )}
      <div className="min-w-0 flex-1 basis-44">
        <h3 className="flex items-center gap-2.5 text-lg font-semibold">
          <DietMark diet={dish.diet} />
          <span className="min-w-0 break-words">{dish.name}</span>
        </h3>
        {dish.description && (
          <p className="mt-0.5 break-words text-muted">{dish.description}</p>
        )}
      </div>
      <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
        <span className="text-lg font-semibold tabular-nums sm:min-w-20 sm:text-right">
          {formatPrice(dish.pricePaise)}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={dish.isAvailable}
          aria-label={`${dish.name} is available`}
          disabled={busy}
          onClick={toggle}
          className="group flex min-h-11 items-center gap-2.5 font-semibold disabled:cursor-wait disabled:opacity-60 sm:w-32"
        >
          <span className="flex h-7 w-12 rounded-full bg-muted/50 p-1 group-aria-checked:justify-end group-aria-checked:bg-leaf">
            <span className="size-5 rounded-full bg-white" />
          </span>
          {dish.isAvailable ? 'On sale' : 'Sold out'}
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${dish.name}`}
          className={quietButton}
        >
          Edit
        </button>
      </div>
    </li>
  );
}
