import { useState } from 'react';
import { primaryButton, quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import type { Change } from '../lib/useWorkspace';
import { CategoryDialog } from '../menu/CategoryDialog';
import { DishDialog } from '../menu/DishDialog';
import { DishRow } from '../menu/DishRow';
import type { Category, Dish } from '../menu/menu';

type Editing =
  | { what: 'category'; category?: Category }
  | { what: 'dish'; categoryId: string; dish?: Dish };

function Menu({ categories, change }: { categories: Category[]; change: Change }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState('');
  const close = () => setEditing(null);

  return (
    <>
      {error && (
        <p role="alert" className="mb-6 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      {categories.length === 0 && (
        <p className="mb-6 text-lg">
          Your menu is empty. Add a category first, such as Starters.
        </p>
      )}
      <div className="space-y-12">
        {categories.map((category) => (
          <section key={category.id} aria-labelledby={category.id}>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2
                id={category.id}
                className="mr-auto w-full min-w-0 font-display text-2xl font-bold break-words sm:w-auto"
              >
                {category.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditing({ what: 'category', category })}
                aria-label={`Edit category ${category.name}`}
                className={quietButton}
              >
                Edit category
              </button>
              <button
                type="button"
                onClick={() => setEditing({ what: 'dish', categoryId: category.id })}
                aria-label={`Add a dish to ${category.name}`}
                className={quietButton}
              >
                Add dish
              </button>
            </div>
            {category.dishes.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface p-5 text-muted">
                No dishes yet.
              </p>
            ) : (
              <ul className="rounded-xl border border-line bg-surface px-5">
                {category.dishes.map((dish) => (
                  <DishRow
                    key={dish.id}
                    dish={dish}
                    change={change}
                    onEdit={() =>
                      setEditing({ what: 'dish', categoryId: category.id, dish })
                    }
                    onError={setError}
                  />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setEditing({ what: 'category' })}
        className={`${primaryButton} mt-10`}
      >
        Add category
      </button>

      {editing?.what === 'category' && (
        <CategoryDialog category={editing.category} change={change} onClose={close} />
      )}
      {editing?.what === 'dish' && (
        <DishDialog
          dish={editing.dish}
          categoryId={editing.categoryId}
          categories={categories}
          change={change}
          onClose={close}
        />
      )}
    </>
  );
}

export function MenuPage() {
  return (
    <Workspace<{ categories: Category[] }> path="/menu" title="Menu">
      {({ categories }, change) => <Menu categories={categories} change={change} />}
    </Workspace>
  );
}
