import { Workspace } from '../components/Workspace';

type Diet = 'VEG' | 'EGG' | 'NON_VEG';

interface KitchenData {
  categories: {
    id: string;
    name: string;
    dishes: { id: string; name: string; diet: Diet; isAvailable: boolean }[];
  }[];
}

const DIETS: Record<Diet, string> = { VEG: 'Veg', EGG: 'Egg', NON_VEG: 'Non-veg' };

export function KitchenPage() {
  return (
    <Workspace<KitchenData> name="kitchen" title="Menu" dark>
      {({ categories }) =>
        categories.length === 0 ? (
          <p className="text-xl">The menu is empty.</p>
        ) : (
          <div className="grid gap-x-14 gap-y-10 md:grid-cols-2">
            {categories.map((category) => (
              <section key={category.id} aria-labelledby={category.id}>
                <h2
                  id={category.id}
                  className="border-b-2 border-saffron pb-2 font-display text-2xl font-bold"
                >
                  {category.name}
                </h2>
                <ul>
                  {category.dishes.map((dish) => (
                    <li
                      key={dish.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-white/20 py-3.5 text-xl"
                    >
                      <span className="font-medium">
                        {dish.name}
                        {!dish.isAvailable && ' (sold out)'}
                      </span>
                      <span className="text-base text-white/80">{DIETS[dish.diet]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )
      }
    </Workspace>
  );
}
