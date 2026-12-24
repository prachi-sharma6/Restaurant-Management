import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDatabase } from '../db/client.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, testDatabaseUrl } from '../db/test-database.js';
import { type Attempt, type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role } from '../generated/prisma/client.js';

const db = createDatabase(testDatabaseUrl());
const app = createApp({ db, secureCookies: false });
const signIn = async (slug: string, role: Role = 'RESTAURANT_ADMIN') =>
  clientFor(app, '/api/tables', await sessionCookie(db, slug, role));

interface Table {
  id: string;
  label: string;
  seats: number;
}
const tablesOf = async (client: Client) =>
  (await client('get', '')).body.tables as Table[];
const everything = () => db.diningTable.findMany({ orderBy: { id: 'asc' } });

let a: Client;
let tablesA: Table[];
let tableB: Table;

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  a = await signIn('saffron-court');
  tablesA = await tablesOf(a);
  tableB = (await tablesOf(await signIn('coastal-leaf')))[0]!;
});

afterAll(() => db.$disconnect());

describe('Tables', () => {
  it('can be added, changed and deleted', async () => {
    const added = await a('post', '').send({ label: ' T10 ', seats: 8 });
    expect(added.status).toBe(201);
    const path = `/${added.body.id}`;
    expect((await a('patch', path).send({ seats: 6 })).status).toBe(204);
    // Sorted as people count, so T10 comes after T2 and T4.
    expect((await tablesOf(a)).at(-1)).toEqual({
      id: added.body.id,
      label: 'T10',
      seats: 6,
    });
    expect((await a('delete', path)).status).toBe(204);
    expect(await tablesOf(a)).toEqual(tablesA);
  });

  it('are refused with wrong details or a used name', async () => {
    const before = await everything();
    for (const part of [
      { label: ' ' },
      { label: 'x'.repeat(21) },
      { seats: 0 },
      { seats: 51 },
      { seats: 2.5 },
      { seats: '4' },
      { restaurantId: 'anything' },
    ]) {
      const added = await a('post', '').send({ label: 'T9', seats: 4, ...part });
      const changed = await a('patch', `/${tablesA[0]!.id}`).send(part);
      expect([added.status, changed.status], JSON.stringify(part)).toEqual([400, 400]);
    }
    const label = tablesA[1]!.label;
    expect((await a('post', '').send({ label, seats: 4 })).status).toBe(409);
    expect((await a('patch', `/${tablesA[0]!.id}`).send({ label })).status).toBe(409);
    expect(await everything()).toEqual(before);
  });

  it("cannot be reached with restaurant B's real ids", async () => {
    const before = await everything();
    const attacks: Attempt[] = [
      ['patch', '', { seats: 1 }],
      ['delete', ''],
    ];
    for (const [method, , body] of attacks) {
      const real = await a(method, `/${tableB.id}`).send(body);
      const unknown = await a(method, `/${crypto.randomUUID()}`).send(body);
      expect([real.status, unknown.status]).toEqual([404, 404]);
      expect(real.body).toEqual(unknown.body);
    }
    expect((await a('delete', '/not-an-id')).status).toBe(404);
    expect(await everything()).toEqual(before);
  });

  it('cannot be managed by other roles or visitors', async () => {
    const before = await everything();
    const waiter = await signIn('saffron-court', 'WAITER');
    const kitchen = await signIn('saffron-court', 'KITCHEN');
    const visitor = clientFor(app, '/api/tables');
    const own = `/${tablesA[0]!.id}`;
    const attempts: Attempt[] = [
      ['get', ''],
      ['post', '', { label: 'T9', seats: 4 }],
      ['patch', own, { seats: 1 }],
      ['delete', own],
    ];
    for (const [method, path, body] of attempts) {
      expect((await waiter(method, path).send(body)).status).toBe(403);
      expect((await kitchen(method, path).send(body)).status).toBe(403);
      expect((await visitor(method, path).send(body)).status).toBe(401);
    }
    expect(await everything()).toEqual(before);
  });
});
