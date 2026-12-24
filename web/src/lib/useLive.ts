import { useEffect } from 'react';

const RECONNECT_MS = 5_000;
const FALLBACK_MS = 30_000;

/**
 * Calls `onChange` whenever the API says that something changed. It also checks now and then,
 * and after coming back to the page, so a lost connection never leaves an old screen for long.
 */
export function useLive(path: string | undefined, onChange: () => void) {
  useEffect(() => {
    if (!path) return;
    let source: EventSource | undefined;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let opened = false;

    const connect = () => {
      if (typeof EventSource === 'undefined') return;
      source = new EventSource(`/api${path}`);
      source.onmessage = onChange;
      source.onopen = () => {
        // Something may have changed while the connection was away.
        if (opened) onChange();
        opened = true;
      };
      source.onerror = () => {
        // Browsers retry by themselves, except after an error answer such as 502.
        if (source?.readyState !== EventSource.CLOSED) return;
        opened = true;
        reconnect = setTimeout(connect, RECONNECT_MS);
      };
    };
    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') onChange();
    };

    connect();
    const fallback = setInterval(checkWhenVisible, FALLBACK_MS);
    document.addEventListener('visibilitychange', checkWhenVisible);
    return () => {
      source?.close();
      clearTimeout(reconnect);
      clearInterval(fallback);
      document.removeEventListener('visibilitychange', checkWhenVisible);
    };
  }, [path, onChange]);
}
