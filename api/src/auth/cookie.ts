import type { CookieOptions, Request, Response } from 'express';
import { SESSION_HOURS } from './sessions.js';

/** Keeps the session token where page scripts and other websites cannot use it. */
export function createSessionCookie({ secure }: { secure: boolean }) {
  // Browsers only accept the __Host- prefix on a secure cookie locked to this one site.
  const name = secure ? '__Host-dineflow_session' : 'dineflow_session';
  const options: CookieOptions = { httpOnly: true, sameSite: 'lax', secure, path: '/' };

  return {
    read(req: Request): string | undefined {
      const token: unknown = req.cookies[name];
      return typeof token === 'string' ? token : undefined;
    },
    write(res: Response, token: string) {
      res.cookie(name, token, { ...options, maxAge: SESSION_HOURS * 60 * 60 * 1000 });
    },
    clear(res: Response) {
      res.clearCookie(name, options);
    },
  };
}

export type SessionCookie = ReturnType<typeof createSessionCookie>;
