import { useRef, useState } from 'react';
import { DietMark } from '../components/DietMark';
import { EditDialog } from '../components/EditDialog';
import { inputStyle } from '../components/form';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { type KnownDish, suggestDishes } from './library';
import { type Category, DIETS, type Dish, priceToText, textToPaise } from './menu';

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

interface DishDialogProps {
  /** Leave out to add a new dish. */
  dish?: Dish;
  categoryId: string;
  categories: Category[];
  change: Change;
  onClose: () => void;
}

export function DishDialog({
  dish,
  categoryId,
  categories,
  change,
  onClose,
}: DishDialogProps) {
  // Remembers a new dish whose photo failed, so saving again does not add it twice.
  const savedId = useRef(dish?.id);

  const photoInput = useRef<HTMLInputElement>(null);

  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(dish?.name ?? '');
  const taken = categories.flatMap(({ dishes }) => dishes).map((other) => other.name);
  const suggestions = dish ? [] : suggestDishes(name, taken);

  const fillIn = (known: KnownDish) => {
    setName(known.name);
    const form = nameInput.current!.form!;
    form.querySelector('textarea')!.value = known.description;
    form.querySelector<HTMLInputElement>(`[value=${known.diet}]`)!.checked = true;
    form.querySelector<HTMLInputElement>('[name=price]')!.focus();
  };

  const save = async (form: FormData) => {
    const pricePaise = textToPaise(String(form.get('price')));
    if (pricePaise === null) {
      throw new Error('Enter a price such as 249 or 249.50, up to ₹1,00,000.');
    }
    const file = photoInput.current?.files?.[0];
    if (file && file.size > MAX_PHOTO_BYTES) {
      throw new Error('This photo is too large. Choose one under 8 MB.');
    }
    const json = {
      name: form.get('name'),
      description: form.get('description'),
      categoryId: form.get('categoryId'),
      diet: form.get('diet'),
      pricePaise,
    };

    await change(async () => {
      if (savedId.current) {
        await api(`/menu/dishes/${savedId.current}`, { method: 'PATCH', json });
      } else {
        const added = await api<{ id: string }>('/menu/dishes', { method: 'POST', json });
        savedId.current = added.id;
      }
      const photoPath = `/menu/dishes/${savedId.current}/photo`;
      if (file) await api(photoPath, { method: 'PUT', file });
      else if (form.get('removePhoto')) await api(photoPath, { method: 'DELETE' });
    });
  };

  return (
    <EditDialog
      title={dish ? 'Edit dish' : 'New dish'}
      deleteLabel="Delete dish"
      onSave={save}
      onDelete={
        dish && (() => change(() => api(`/menu/dishes/${dish.id}`, { method: 'DELETE' })))
      }
      onClose={onClose}
    >
      <label className="mt-6 block font-semibold">
        Name
        <input
          ref={nameInput}
          name="name"
          required
          maxLength={80}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputStyle}
        />
      </label>
      {suggestions.length > 0 && (
        <div
          role="group"
          aria-label="Suggested dishes"
          className="mt-3 flex flex-wrap gap-2"
        >
          {suggestions.map((known) => (
            <button
              key={known.name}
              type="button"
              onClick={() => fillIn(known)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-leaf-soft px-3.5 font-semibold hover:bg-saffron-soft"
            >
              <DietMark diet={known.diet} />
              {known.name}
            </button>
          ))}
        </div>
      )}
      <label className="mt-5 block font-semibold">
        Description (optional)
        <textarea
          name="description"
          rows={2}
          maxLength={300}
          defaultValue={dish?.description}
          className={`${inputStyle} py-3`}
        />
      </label>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="block font-semibold">
          Price in ₹
          <input
            name="price"
            required
            inputMode="decimal"
            autoComplete="off"
            defaultValue={dish && priceToText(dish.pricePaise)}
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          Category
          <select name="categoryId" defaultValue={categoryId} className={inputStyle}>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="mt-5">
        <legend className="font-semibold">Food type</legend>
        <div className="mt-1.5 flex flex-wrap gap-x-6">
          {Object.entries(DIETS).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2.5 text-lg">
              <input
                type="radio"
                name="diet"
                value={value}
                required
                defaultChecked={dish?.diet === value}
                className="size-5 accent-leaf"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-5 block font-semibold">
        {dish?.photoId ? 'Replace photo' : 'Photo (optional)'}
        <input
          ref={photoInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="mt-1.5 block w-full text-base font-normal file:mr-4 file:min-h-11 file:rounded-lg file:border file:border-solid file:border-muted/60 file:bg-white file:px-4 file:font-semibold"
        />
      </label>
      {dish?.photoId && (
        <label className="mt-3 flex min-h-11 items-center gap-2.5 text-lg">
          <input type="checkbox" name="removePhoto" className="size-5 accent-leaf" />
          Remove the current photo
        </label>
      )}
    </EditDialog>
  );
}
