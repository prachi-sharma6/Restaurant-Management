import { type ReactNode, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import type { ApiError } from '../lib/api';
import { useWorkspace } from '../lib/useWorkspace';
import { Brand } from './Brand';
import { LoadFailed, Loading } from './Feedback';

interface WorkspaceProps<T> {
  name: string;
  title: string;
  /** The kitchen uses a dark screen that is easy to read from a distance. */
  dark?: boolean;
  children: (data: T) => ReactNode;
}

/** The frame around every signed-in page: who you are, where you work, and signing out. */
export function Workspace<T>({ name, title, dark = false, children }: WorkspaceProps<T>) {
  const { user, signOut } = useAuth();
  const { state, retry } = useWorkspace<T>(name);
  const [signOutError, setSignOutError] = useState('');

  const leave = () => {
    setSignOutError('');
    signOut().catch((error: ApiError) => setSignOutError(error.message));
  };

  return (
    <div className={`min-h-dvh ${dark ? 'bg-leaf text-white' : ''}`}>
      <header
        className={`border-b ${dark ? 'border-white/20' : 'border-line bg-surface'}`}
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
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        {signOutError && (
          <p role="alert" className="mb-6 rounded-lg bg-chili-soft p-4 text-chili">
            You are still signed in. {signOutError}
          </p>
        )}
        {user?.restaurant && <p className="text-lg opacity-75">{user.restaurant.name}</p>}
        <h1 className="mb-8 font-display text-4xl font-bold tracking-tight sm:text-5xl">
          {title}
        </h1>
        {state.status === 'loading' && <Loading />}
        {state.status === 'failed' && (
          <LoadFailed message={state.message} onRetry={retry} />
        )}
        {state.status === 'ready' && children(state.data)}
      </main>
    </div>
  );
}
