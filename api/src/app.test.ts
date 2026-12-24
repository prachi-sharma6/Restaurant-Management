import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDatabase } from './db/client.js';
import { testDatabaseUrl } from './db/test-database.js';

const db = createDatabase(testDatabaseUrl());
const offlineDb = createDatabase('postgresql://nobody:x@127.0.0.1:1/none');
const app = createApp({ db, secureCookies: false });

afterAll(() => Promise.all([db.$disconnect(), offlineDb.$disconnect()]));

describe('API', () => {
  it('reports that it is healthy', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ api: 'connected', database: 'connected' });
  });

  it('answers 503 when the database is offline', async () => {
    const res = await request(createApp({ db: offlineDb, secureCookies: false })).get(
      '/api/health',
    );
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ api: 'connected', database: 'offline' });
  });

  it('answers unknown addresses with a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects malformed JSON without exposing internal details', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken"');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'BAD_REQUEST', message: 'The request is invalid.' },
    });
  });
});
