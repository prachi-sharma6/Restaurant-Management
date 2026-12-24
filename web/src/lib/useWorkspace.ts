import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { api, ApiError } from './api';

type State<T> =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; data: T };

/** Loads a role's page. If the session is over, sends the person back to the login page. */
export function useWorkspace<T>(name: string) {
  const { endSession } = useAuth();
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api<T>(`/workspaces/${name}`)
      .then((data) => {
        if (active) setState({ status: 'ready', data });
      })
      .catch((error: ApiError) => {
        if (!active) return;
        if (error.status === 401) endSession();
        else setState({ status: 'failed', message: error.message });
      });
    return () => {
      active = false;
    };
  }, [name, attempt, endSession]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}
