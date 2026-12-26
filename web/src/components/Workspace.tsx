import { type ReactNode, useState } from 'react';
import { NavLink } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import type { ApiError } from '../lib/api';
import { type Change, useLoaded } from '../lib/useLoaded';
import { Brand } from './Brand';
import { LoadFailed, Loading } from './Feedback';

interface WorkspaceProps<T> {
  /** Where the API serves this page's data. */
  path: string;
  /** An address that signals changes, for pages that stay open. */
  live?: string;
  title: string;
  /** The kitchen uses a dark screen that is easy to read from a distance. */
  dark?: boolean;
  children: (data: T, change: Change) => ReactNode;
}

const ADMIN_PAGES = [
  { to: '/admin', label: 'Overview' },
  { to: '/admin/menu', label: 'Menu' },
  { to: '/admin/tables', label: 'Tables' },
  { to: '/admin/reservations', label: 'Reservations' },
  { to: '/admin/rooms', label: 'Rooms' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/staff', label: 'Staff' },
  { to: '/admin/billing', label: 'Billing' },
  { to: '/admin/reports', label: 'Reports' },
];

/** On a phone the pages do not all fit, so bring the current one into view. */
const showCurrentPage = (nav: HTMLElement | null) =>
  nav
    ?.querySelector('[aria-current=page]')
    ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });

/** The frame around every signed-in page: who you are, where you work, and signing out. */
export function Workspace<T>({
  path,
  live,
  title,
  dark = false,
  children,
}: WorkspaceProps<T>) {
  const { user, signOut, endSession } = useAuth();
  const { state, retry, change } = useLoaded<T>(path, {
    live,
    onSignedOut: endSession,
  });
  const [signOutError, setSignOutError] = useState('');

  const leave = () => {
    setSignOutError('');
    signOut().catch((error: ApiError) => setSignOutError(error.message));
  };

  return (
    <div className={`min-h-dvh ${dark ? 'bg-leaf text-white' : ''}`}>
      <header
        className={`border-b print:hidden ${dark ? 'border-white/20' : 'border-line bg-surface'}`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8">
          <Brand />
          {user && (
            <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
              <p className="leading-tight sm:text-right">
                <span className="block font-semibold">{user.name}</span>
                <span className="text-sm opacity-75">{ROLES[user.role].label}</span>
              </p>
              <button
                type="button"
                onClick={leave}
                className="min-h-11 shrink-0 rounded-lg border border-current px-4 font-semibold hover:bg-saffron hover:text-ink"
              >
                Sign out
              </button>
            </div>
          )}
          {user?.role === 'RESTAURANT_ADMIN' && (
            <nav
              ref={showCurrentPage}
              aria-label="Pages"
              className="-mb-4 flex w-full gap-6 overflow-x-auto sm:gap-7"
            >
              {ADMIN_PAGES.map(({ to, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end
                  className="border-b-4 border-transparent py-2.5 text-lg font-semibold text-muted hover:text-ink aria-[current=page]:border-saffron aria-[current=page]:text-ink"
                >
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        {signOutError && (
          <p role="alert" className="mb-6 rounded-lg bg-chili-soft p-4 text-chili">
            You are still signed in. {signOutError}
          </p>
        )}
        {state.status === 'ready' && state.offline && (
          <p
            role="alert"
            className="mb-6 rounded-lg bg-saffron p-4 text-lg font-semibold text-ink"
          >
            No connection. This may be out of date.
          </p>
        )}
        {user?.restaurant && <p className="text-lg opacity-75">{user.restaurant.name}</p>}
        <h1 className="mb-8 print:hidden font-display text-4xl font-bold tracking-tight sm:text-5xl">
          {title}
        </h1>
        {state.status === 'loading' && <Loading />}
        {state.status === 'failed' && (
          <LoadFailed message={state.message} onRetry={retry} />
        )}
        {state.status === 'ready' && children(state.data, change)}
      </main>
    </div>
  );
}
