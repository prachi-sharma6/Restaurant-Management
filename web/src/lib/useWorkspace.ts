import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { api, ApiError } from './api';

type State<T> =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; data: T };

/** Sends changes to the API, then shows the page's latest data. Fails with an ApiError. */
export type Change = (send: () => Promise<unknown>) => Promise<void>;

/** Loads a page's data. If the session is over, sends the person back to the login page. */
export function useWorkspace<T>(path: string) {
  const { endSession } = useAuth();
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  // Answers can arrive out of order, so only the newest one is shown.
  const newest = useRef(0);

  const load = useCallback(() => {
    const current = ++newest.current;
    return api<T>(path)
      .then((data) => {
        if (current === newest.current) setState({ status: 'ready', data });
      })
      .catch(({ status, message }: ApiError) => {
        if (current !== newest.current) return;
        if (status === 401) endSession();
        else setState({ status: 'failed', message });
      });
  }, [path, endSession]);

  useEffect(() => {
    const latest = newest;
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    void load();
  }, [load]);

  const change = useCallback<Change>(
    async (send) => {
      try {
        await send();
      } catch (error) {
        if ((error as ApiError).status === 401) endSession();
        throw error;
      }
      await load();
    },
    [load, endSession],
  );

  return { state, retry, change };
}
