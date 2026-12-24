import { Prisma } from '../generated/prisma/client.js';

/** An error whose message is safe to show to the person using the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Database errors by Prisma code, turned into something the person can act on. */
export async function explain<T>(
  work: Promise<T>,
  errors: Record<string, () => HttpError>,
) {
  try {
    return await work;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && errors[error.code]) {
      throw errors[error.code]!();
    }
    throw error;
  }
}
