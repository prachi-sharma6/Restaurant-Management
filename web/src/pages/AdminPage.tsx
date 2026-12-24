import { type Role, ROLES } from '../auth/roles';
import { Workspace } from '../components/Workspace';

interface AdminData {
  dishes: number;
  tables: number;
  staff: { id: string; name: string; role: Role; isActive: boolean }[];
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-lg text-muted">{label}</dt>
      <dd className="font-display text-5xl font-bold text-leaf tabular-nums">{value}</dd>
    </div>
  );
}

export function AdminPage() {
  return (
    <Workspace<AdminData> path="/workspaces/admin" title="Overview">
      {({ dishes, tables, staff }) => (
        <div className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <dl className="flex gap-12 lg:flex-col lg:gap-8">
            <Figure label="Dishes on the menu" value={dishes} />
            <Figure label="Tables" value={tables} />
          </dl>
          <section aria-labelledby="staff-title">
            <h2 id="staff-title" className="font-display text-2xl font-bold">
              Staff
            </h2>
            <ul className="mt-4 rounded-xl border border-line bg-surface px-5 text-lg">
              {staff.map((person) => (
                <li
                  key={person.id}
                  className="flex flex-wrap justify-between gap-x-6 border-t border-line py-4 first:border-t-0"
                >
                  <span className="font-semibold">{person.name}</span>
                  <span className="text-muted">
                    {ROLES[person.role].label}
                    {!person.isActive && ' (turned off)'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Workspace>
  );
}
