import express, { type RequestHandler, Router } from 'express';
import { describe, expect, it } from 'vitest';
import { allowAnyone } from '../auth/guards.js';
import { requireAccessRules } from './access-rules.js';

const handler: RequestHandler = (_req, res) => void res.end();

const appWith = (addRoutes: (router: Router) => void) => {
  const router = Router();
  addRoutes(router);
  const app = express();
  app.use('/api', Router().use('/nested', router));
  return () => requireAccessRules(app);
};

describe('Access rules', () => {
  it('accept routes that say who may use them', () => {
    expect(appWith((router) => router.get('/menu', allowAnyone, handler))).not.toThrow();
  });

  it('stop the API when a route has none', () => {
    expect(appWith((router) => router.get('/menu', handler))).toThrow(/GET \/menu/);
  });

  it('stop the API when the rule comes after another handler', () => {
    const late = appWith((router) => router.post('/menu', handler, allowAnyone));
    expect(late).toThrow(/POST \/menu/);
  });

  it('check every method of a shared address', () => {
    const mixed = appWith((router) =>
      router.route('/menu').get(allowAnyone, handler).delete(handler),
    );
    expect(mixed).toThrow(/DELETE \/menu/);
  });
});
