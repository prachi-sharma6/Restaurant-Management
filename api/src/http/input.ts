import { z } from 'zod';
import { HttpError } from './errors.js';

/** Text typed by a person. PostgreSQL cannot store the zero character. */
export const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !value.includes('\0'));

/** Checks a request body and answers with one clear message if it is wrong. */
export function parseBody<T>(schema: z.ZodType<T>, body: unknown, message: string): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new HttpError(400, 'BAD_REQUEST', message);
  return result.data;
}

const idSchema = z.uuid();

/** An id from the address. A badly formed one is treated like one that does not exist. */
export function parseId(id: unknown, notFound: HttpError): string {
  const result = idSchema.safeParse(id);
  if (!result.success) throw notFound;
  return result.data;
}
