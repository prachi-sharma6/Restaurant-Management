import { useCallback, useEffect, useState } from 'react';

export type ServiceStatus = 'checking' | 'connected' | 'offline' | 'unknown';

export interface Health {
  api: ServiceStatus;
  database: ServiceStatus;
}

const TIMEOUT_MS = 5_000;
const CHECKING: Health = { api: 'checking', database: 'checking' };
// Without the API there is no way to ask about the database.
const API_OFFLINE: Health = { api: 'offline', database: 'unknown' };

async function requestHealth(): Promise<Health> {
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // The API answers 503 when only its database is offline, so read the body either way.
    const body = await res.json();
    if (body.api !== 'connected') return API_OFFLINE;
    return {
      api: 'connected',
      database: body.database === 'connected' ? 'connected' : 'offline',
    };
  } catch {
    return API_OFFLINE;
  }
}

export function useHealth() {
  const [health, setHealth] = useState<Health>(CHECKING);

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
    setHealth(CHECKING);
    setHealth(await requestHealth());
  }, []);

  return { health, checkAgain };
}
