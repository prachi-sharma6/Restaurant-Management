import { Workspace } from '../components/Workspace';

interface PlatformData {
  restaurants: {
    id: string;
    name: string;
    staff: number;
    tables: number;
    dishes: number;
  }[];
}

export function PlatformPage() {
  return (
    <Workspace<PlatformData> path="/workspaces/platform" title="Restaurants">
      {({ restaurants }) =>
        restaurants.length === 0 ? (
          <p className="text-lg text-muted">There are no restaurants yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-lg tabular-nums">
              <thead className="text-base text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium sm:px-6">Name</th>
                  <th className="px-4 py-3 text-right font-medium">Staff</th>
                  <th className="px-4 py-3 text-right font-medium">Tables</th>
                  <th className="px-4 py-3 text-right font-medium sm:px-6">Dishes</th>
                </tr>
              </thead>
              <tbody>
                {restaurants.map((restaurant) => (
                  <tr key={restaurant.id} className="border-t border-line">
                    <th scope="row" className="px-4 py-4 font-semibold sm:px-6">
                      {restaurant.name}
                    </th>
                    <td className="px-4 py-4 text-right">{restaurant.staff}</td>
                    <td className="px-4 py-4 text-right">{restaurant.tables}</td>
                    <td className="px-4 py-4 text-right sm:px-6">{restaurant.dishes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </Workspace>
  );
}
