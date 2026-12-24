import { useCallback, useEffect, useState } from 'react';

export type ApiHealth = 'checking' | 'connected' | 'offline';

const TIMEOUT_MS = 5_000;

async function requestHealth(): Promise<ApiHealth> {
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await res.json();
    return res.ok && body.status === 'ok' ? 'connected' : 'offline';
  } catch {
    return 'offline';
  }
}

export function useApiHealth() {
  const [health, setHealth] = useState<ApiHealth>('checking');

  useEffect(() => {
    let active = true;
    void requestHealth().then((result) => {
      if (active) setHealth(result);
    });
    return () => {
      active = false;
    };
  }, []);

  const checkAgain = useCallback(async () => {
    setHealth('checking');
    setHealth(await requestHealth());
  }, []);

  return { health, checkAgain };
}
