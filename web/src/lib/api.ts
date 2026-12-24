/** A failed request, with a message that can be shown to the person using the app. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const UNREACHABLE = 'DineFlow can’t be reached. Check your connection and try again.';

export async function api<T>(path: string, init: { post?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      signal: AbortSignal.timeout(15_000),
      ...('post' in init && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(init.post),
      }),
    });
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }

  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok || body === null) {
    throw new ApiError(res.status, body?.error?.message ?? UNREACHABLE);
  }
  return body as T;
}
