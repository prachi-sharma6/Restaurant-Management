import request from 'supertest';
import type { createApp } from '../app.js';
import { startSession } from '../auth/sessions.js';
import type { Role } from '../generated/prisma/client.js';
import type { Database } from './client.js';

export type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
export type Attempt = [Method, string, object?];
type App = ReturnType<typeof createApp>;

/** Sends requests as nobody, or with a session cookie. */
export const clientFor =
  (app: App, base: string, cookie = '') =>
  (method: Method, path: string) =>
    request(app)[method](`${base}${path}`).set('Cookie', cookie);
export type Client = ReturnType<typeof clientFor>;

/** Signs in without a password, because checking one is slow on purpose. */
export async function sessionCookie(db: Database, slug: string, role: Role) {
  const { id } = await db.user.findFirstOrThrow({
    where: { restaurant: { slug }, role },
  });
  return `dineflow_session=${await startSession(db, id)}`;
}
