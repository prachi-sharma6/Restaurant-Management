import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type ApiError } from './api';
import { useLive } from './useLive';

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  /** `offline` means this is the last known data and the newest could not be loaded. */
  | { status: 'ready'; data: T; offline: boolean };

/** Sends changes to the API, then shows the page's latest data. Fails with an ApiError. */
export type Change = (send: () => Promise<unknown>) => Promise<void>;

interface Options {
  /** An address that signals changes, to keep the page up to date by itself. */
  live?: string;
  onSignedOut?: () => void;
}

/** Loads a page's data and keeps it fresh. */
export function useLoaded<T>(path: string, { live, onSignedOut }: Options = {}) {
  const [state, setState] = useState<Loaded<T>>({ status: 'loading' });
  // Answers can arrive out of order, so only the newest one is shown.
  const newest = useRef(0);

  const load = useCallback(() => {
    const current = ++newest.current;
    return api<T>(path)
      .then((data) => {
        if (current === newest.current) {
          setState({ status: 'ready', data, offline: false });
        }
      })
      .catch(({ status, message }: ApiError) => {
        if (current !== newest.current) return;
        if (status === 401 && onSignedOut) {
          onSignedOut();
          return;
        }
        // A kitchen must not lose its orders from the screen when the network drops.
        const temporary = status === 0 || status >= 500;
        setState((last) =>
          last.status === 'ready' && temporary
            ? { ...last, offline: true }
            : { status: 'failed', message },
        );
      });
  }, [path, onSignedOut]);

  useEffect(() => {
    const latest = newest;
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const refresh = useCallback(() => void load(), [load]);
  useLive(live, refresh);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    void load();
  }, [load]);

  const change = useCallback<Change>(
    async (send) => {
      try {
        await send();
      } catch (error) {
        if ((error as ApiError).status === 401 && onSignedOut) onSignedOut();
        // The page may be out of date, which is often why the change was refused.
        else void load();
        throw error;
      }
      await load();
    },
    [load, onSignedOut],
  );

  return { state, retry, change };
}
