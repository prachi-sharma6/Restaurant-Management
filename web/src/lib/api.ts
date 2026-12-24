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

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  json?: unknown;
  file?: File;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method, json, file } = options;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      // A photo can take a while on a slow connection.
      signal: AbortSignal.timeout(file ? 60_000 : 15_000),
      method: method ?? 'GET',
      ...(json !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      }),
      ...(file && { headers: { 'Content-Type': file.type }, body: file }),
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
