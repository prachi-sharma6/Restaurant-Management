import { Workspace } from '../components/Workspace';

interface WaiterData {
  tables: { id: string; label: string; seats: number }[];
}

export function WaiterPage() {
  return (
    <Workspace<WaiterData> path="/workspaces/waiter" title="Tables">
      {({ tables }) =>
        tables.length === 0 ? (
          <p className="text-lg text-muted">Your restaurant has no tables yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {tables.map((table) => (
              <li
                key={table.id}
                className="rounded-xl border border-line bg-surface px-5 py-6"
              >
                <p className="font-display text-3xl font-bold text-leaf">{table.label}</p>
                <p className="mt-1 text-lg text-muted">
                  {table.seats} {table.seats === 1 ? 'seat' : 'seats'}
                </p>
              </li>
            ))}
          </ul>
        )
      }
    </Workspace>
  );
}
