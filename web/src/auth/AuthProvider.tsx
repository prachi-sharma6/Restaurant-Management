import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { LoadFailed, Loading } from '../components/Feedback';
import { api, ApiError } from '../lib/api';
import { type Auth, AuthContext } from './AuthContext';
import type { Role, User } from './roles';

type State =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; user: User | null; sessionEnded: boolean };

async function loadSession(): Promise<State> {
  try {
    const { user } = await api<{ user: User | null }>('/auth/session');
    return { status: 'ready', user, sessionEnded: false };
  } catch (error) {
    return { status: 'failed', message: (error as ApiError).message };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    void loadSession().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      json: { email, password },
    });
    setState({ status: 'ready', user, sessionEnded: false });
  }, []);

  const signInToDemo = useCallback(async (role: Role) => {
    const { user } = await api<{ user: User }>('/demo/sign-in', {
      method: 'POST',
      json: { role },
    });
    setState({ status: 'ready', user, sessionEnded: false });
  }, []);

  const signOut = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' });
    setState({ status: 'ready', user: null, sessionEnded: false });
  }, []);

  const endSession = useCallback(() => {
    setState({ status: 'ready', user: null, sessionEnded: true });
  }, []);

  const auth = useMemo<Auth | null>(
    () =>
      state.status === 'ready'
        ? {
            user: state.user,
            sessionEnded: state.sessionEnded,
            signIn,
            signInToDemo,
            signOut,
            endSession,
          }
        : null,
    [state, signIn, signInToDemo, signOut, endSession],
  );

  if (state.status === 'failed') {
    const retry = async () => {
      setState({ status: 'loading' });
      setState(await loadSession());
    };
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <LoadFailed message={state.message} onRetry={retry} />
      </main>
    );
  }
  if (!auth) return <Loading />;
  return <AuthContext value={auth}>{children}</AuthContext>;
}
