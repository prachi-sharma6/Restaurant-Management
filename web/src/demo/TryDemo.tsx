import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { type Role, ROLES } from '../auth/roles';
import { primaryButton, quietButton } from '../components/form';
import { useAction } from '../orders/useAction';
import type { Demo } from './DemoContext';

const ROLE_ORDER: Role[] = ['KITCHEN', 'WAITER', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'];

/** Lets visitors of the public demo in with one click. */
export function TryDemo({
  demo,
  heading: Heading = 'h1',
  onSignedIn,
}: {
  demo: Demo;
  heading?: 'h1' | 'h2';
  onSignedIn?: (role: Role) => void;
}) {
  const RolesHeading = Heading === 'h1' ? 'h2' : 'h3';
  const { signInToDemo } = useAuth();
  const { busy, error, run } = useAction();
  const [chosen, setChosen] = useState<Role>();

  const open = (role: Role) => {
    setChosen(role);
    void run(async () => {
      await signInToDemo(role);
      onSignedIn?.(role);
    });
  };

  return (
    <section aria-labelledby="try-demo" className="mb-10 w-full">
      <Heading id="try-demo" className="font-display text-4xl font-bold tracking-tight">
        Try the demo
      </Heading>
      <p className="mt-3 text-lg">
        Order as a guest, then open the kitchen here to see your order arrive.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {demo.guestPath && (
          <a
            href={demo.guestPath}
            target="_blank"
            rel="noreferrer"
            className={`${primaryButton} inline-flex items-center`}
          >
            Order as a guest
          </a>
        )}
        {demo.roomPath && (
          <a
            href={demo.roomPath}
            target="_blank"
            rel="noreferrer"
            className={`${quietButton} inline-flex min-h-12 items-center`}
          >
            Order to a hotel room
          </a>
        )}
        <a
          href={demo.restaurantPath}
          target="_blank"
          rel="noreferrer"
          className={`${quietButton} inline-flex min-h-12 items-center`}
        >
          Visit the restaurant
        </a>
        <a
          href={demo.bookingPath}
          target="_blank"
          rel="noreferrer"
          className={`${quietButton} inline-flex min-h-12 items-center`}
        >
          Book a table
        </a>
        <a
          href="/stays"
          target="_blank"
          rel="noreferrer"
          className={`${quietButton} inline-flex min-h-12 items-center`}
        >
          Find a room
        </a>
      </div>
      <RolesHeading className="mt-7 font-semibold">
        Open as staff, no password needed
      </RolesHeading>
      <div className="mt-2.5 grid grid-cols-2 gap-3">
        {ROLE_ORDER.map((role) => (
          <button
            key={role}
            type="button"
            disabled={busy}
            onClick={() => open(role)}
            className={`${quietButton} min-h-12 bg-surface`}
          >
            {busy && chosen === role ? 'Opening…' : ROLES[role].label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-5 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
    </section>
  );
}
