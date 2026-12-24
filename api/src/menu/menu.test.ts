import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { startSession } from '../auth/sessions.js';
import { createDatabase } from '../db/client.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, testDatabaseUrl } from '../db/test-database.js';
import type { Role } from '../generated/prisma/client.js';

const db = createDatabase(testDatabaseUrl());
const app = createApp({ db, secureCookies: false });

interface Dish {
  id: string;
  categoryId: string;
  name: string;
  pricePaise: number;
  isAvailable: boolean;
  photoId: string | null;
}
interface Category {
  id: string;
  name: string;
  dishes: Dish[];
}
type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

const signIn = async (slug: string, role: Role = 'RESTAURANT_ADMIN') => {
  const { id } = await db.user.findFirstOrThrow({
    where: { restaurant: { slug }, role },
  });
  const cookie = `dineflow_session=${await startSession(db, id)}`;
  return (method: Method, path: string) =>
    request(app)[method](`/api/menu${path}`).set('Cookie', cookie);
};
type Client = Awaited<ReturnType<typeof signIn>>;

const menuOf = async (client: Client) =>
  (await client('get', '')).body.categories as Category[];
const dishNamed = (menu: Category[], name: string) =>
  menu.flatMap((category) => category.dishes).find((dish) => dish.name === name);

const picture = (width = 60, height = 40) =>
  sharp({ create: { width, height, channels: 3, background: '#c33' } });
const upload = async (client: Client, dishId: string, file?: Buffer) =>
  client('put', `/dishes/${dishId}/photo`)
    .set('Content-Type', 'image/jpeg')
    .send(file ?? (await picture().jpeg().toBuffer()));

let a: Client;
let b: Client;
let menuA: Category[];
let menuB: Category[];
const newDish = () => ({
  name: 'Masala Chai',
  pricePaise: 4950,
  diet: 'VEG',
  categoryId: menuA[0]!.id,
});

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  a = await signIn('saffron-court');
  b = await signIn('coastal-leaf');
  menuA = await menuOf(a);
  menuB = await menuOf(b);
});

afterAll(() => db.$disconnect());

describe('Categories', () => {
  it('can be added at the end, renamed and deleted', async () => {
    const added = await a('post', '/categories').send({ name: '  Drinks ' });
    expect(added.status).toBe(201);
    expect((await menuOf(a)).at(-1)).toEqual({
      id: added.body.id,
      name: 'Drinks',
      dishes: [],
    });

    const path = `/categories/${added.body.id}`;
    expect((await a('patch', path).send({ name: 'Cold drinks' })).status).toBe(204);
    expect((await menuOf(a)).at(-1)?.name).toBe('Cold drinks');
    expect((await a('delete', path)).status).toBe(204);
    expect(await menuOf(a)).toEqual(menuA);
  });

  it('need a name that is not used yet', async () => {
    for (const name of ['', '   ', 'x'.repeat(61), 'a\0b', undefined]) {
      expect((await a('post', '/categories').send({ name })).status).toBe(400);
    }
    const taken = await a('post', '/categories').send({ name: menuA[0]!.name });
    expect(taken.status).toBe(409);
    expect(taken.body.error.message).toMatch(/already have/);
  });

  it('cannot be deleted while they have dishes', async () => {
    const answer = await a('delete', `/categories/${menuA[0]!.id}`);
    expect(answer.status).toBe(409);
    expect(answer.body.error.code).toBe('CATEGORY_NOT_EMPTY');
    expect(await menuOf(a)).toEqual(menuA);
  });
});

describe('Dishes', () => {
  it('can be added, changed, sold out and deleted', async () => {
    const added = await a('post', '/dishes').send(newDish());
    expect(added.status).toBe(201);
    expect(dishNamed(await menuOf(a), 'Masala Chai')).toMatchObject({
      ...newDish(),
      isAvailable: true,
      photoId: null,
    });

    const path = `/dishes/${added.body.id}`;
    const changes = { pricePaise: 6000, categoryId: menuA[1]!.id };
    expect((await a('patch', path).send(changes)).status).toBe(204);
    expect((await a('patch', path).send({ isAvailable: false })).status).toBe(204);
    expect(dishNamed(await menuOf(a), 'Masala Chai')).toMatchObject({
      ...changes,
      isAvailable: false,
    });

    expect((await a('delete', path)).status).toBe(204);
    expect(await menuOf(a)).toEqual(menuA);
  });

  it('are refused with wrong details', async () => {
    const wrong: object[] = [
      { name: ' ' },
      { pricePaise: -1 },
      { pricePaise: 10.5 },
      { pricePaise: '100' },
      { pricePaise: 1e12 },
      { diet: 'FISH' },
      { description: 'x'.repeat(301) },
      { restaurantId: 'anything' },
    ];
    const dish = menuA[0]!.dishes[0]!;
    for (const part of wrong) {
      const added = await a('post', '/dishes').send({ ...newDish(), ...part });
      expect(added.status, JSON.stringify(part)).toBe(400);
      const changed = await a('patch', `/dishes/${dish.id}`).send(part);
      expect(changed.status, JSON.stringify(part)).toBe(400);
    }
    expect(await menuOf(a)).toEqual(menuA);
  });

  it('need a name that is not used yet', async () => {
    const { name } = menuA[1]!.dishes[0]!;
    const answer = await a('post', '/dishes').send({ ...newDish(), name });
    expect(answer.status).toBe(409);
  });
});

describe('Photos', () => {
  it('are made small, without hidden details, and get a new address each time', async () => {
    const dish = menuA[0]!.dishes[0]!;
    const large = await picture(3000, 1500)
      .withExif({ IFD0: { Copyright: 'secret-place' } })
      .jpeg()
      .toBuffer();
    expect(large.includes('secret-place')).toBe(true);

    const first = await upload(a, dish.id, large);
    expect(first.status).toBe(200);
    expect(dishNamed(await menuOf(a), dish.name)?.photoId).toBe(first.body.photoId);

    const photo = await a('get', `/photos/${first.body.photoId}`).responseType('blob');
    expect(photo.headers['content-type']).toBe('image/webp');
    expect(photo.headers['cache-control']).toContain('private');
    const stored = photo.body as Buffer;
    expect(await sharp(stored).metadata()).toMatchObject({
      format: 'webp',
      width: 1000,
      height: 500,
    });
    expect(stored.includes('secret-place')).toBe(false);

    const second = await upload(a, dish.id);
    expect(second.body.photoId).not.toBe(first.body.photoId);
    expect((await a('get', `/photos/${first.body.photoId}`)).status).toBe(404);
  });

  it('can be removed, and go away with their dish', async () => {
    const dish = menuA[0]!.dishes[0]!;
    await upload(a, dish.id);
    expect((await a('delete', `/dishes/${dish.id}/photo`)).status).toBe(204);
    expect((await a('delete', `/dishes/${dish.id}/photo`)).status).toBe(404);

    await upload(a, dish.id);
    expect((await a('delete', `/dishes/${dish.id}`)).status).toBe(204);
    expect(await db.dishPhoto.count()).toBe(0);
  });

  it('must really be photos of a reasonable size', async () => {
    const dish = menuA[0]!.dishes[0]!;
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
    );
    const page = Buffer.from('<script>alert(1)</script>');
    const cutOff = (await picture(400, 400).jpeg().toBuffer()).subarray(0, 300);
    const unpacksHuge = await picture(9000, 9000).png().toBuffer();
    for (const file of [svg, page, cutOff, unpacksHuge, Buffer.alloc(0)]) {
      expect((await upload(a, dish.id, file)).status).toBe(400);
    }
    const heavy = await upload(a, dish.id, Buffer.alloc(8 * 1024 * 1024 + 1));
    expect(heavy.status).toBe(413);
    const json = await a('put', `/dishes/${dish.id}/photo`).send({ file: 'x' });
    expect(json.status).toBe(400);
    expect(await db.dishPhoto.count()).toBe(0);
  });
});

describe('Who can manage a menu', () => {
  /** Every address of the menu API that works on one thing, aimed at restaurant B. */
  const attacks = async () => {
    const category = menuB[0]!;
    const dish = category.dishes[0]!;
    const { photoId } = (await upload(b, dish.id)).body as { photoId: string };
    const file = await picture().jpeg().toBuffer();
    return [
      ['patch', `/categories/${category.id}`, { name: 'Taken over' }],
      ['delete', `/categories/${category.id}`],
      ['patch', `/dishes/${dish.id}`, { pricePaise: 1 }],
      ['patch', `/dishes/${dish.id}`, { categoryId: menuA[0]!.id }],
      ['delete', `/dishes/${dish.id}`],
      ['put', `/dishes/${dish.id}/photo`, file],
      ['delete', `/dishes/${dish.id}/photo`],
      ['get', `/photos/${photoId}`],
    ] as [Method, string, (object | Buffer)?][];
  };
  const run = (client: Client, [method, path, body]: [Method, string, unknown?]) => {
    const attempt = client(method, path);
    if (Buffer.isBuffer(body))
      return attempt.set('Content-Type', 'image/jpeg').send(body);
    return body ? attempt.send(body) : attempt;
  };
  const everythingInB = () =>
    Promise.all([
      db.category.findMany({ orderBy: { id: 'asc' } }),
      db.menuItem.findMany({ orderBy: { id: 'asc' } }),
      db.dishPhoto.findMany({ orderBy: { id: 'asc' } }),
    ]);

  it("answers 'not found' when A uses B's real ids, and changes nothing", async () => {
    const list = await attacks();
    const before = await everythingInB();
    for (const attack of list) {
      const answer = await run(a, attack);
      expect(answer.status, `${attack[0]} ${attack[1]}`).toBe(404);
      // The same words as for an id that was never used, so A learns nothing.
      const unknown = attack[1].replace(/[0-9a-f-]{36}/, crypto.randomUUID());
      const { body } = await run(a, [attack[0], unknown, attack[2]]);
      expect(answer.body).toEqual(body);
    }
    expect(await everythingInB()).toEqual(before);
  });

  it("does not let A put a dish in B's category", async () => {
    const before = await everythingInB();
    const categoryId = menuB[0]!.id;
    const own = menuA[0]!.dishes[0]!;
    const added = await a('post', '/dishes').send({ ...newDish(), categoryId });
    const moved = await a('patch', `/dishes/${own.id}`).send({ categoryId });
    expect([added.status, moved.status]).toEqual([400, 400]);
    expect(await everythingInB()).toEqual(before);
  });

  it('does not let other roles or visitors in', async () => {
    const waiter = await signIn('coastal-leaf', 'WAITER');
    const kitchen = await signIn('coastal-leaf', 'KITCHEN');
    const visitor: Client = (method, path) => request(app)[method](`/api/menu${path}`);
    const list: [Method, string, unknown?][] = [
      ...(await attacks()),
      ['get', ''],
      ['post', '/categories', { name: 'New' }],
      ['post', '/dishes', { ...newDish(), categoryId: menuB[0]!.id }],
    ];
    const before = await everythingInB();
    for (const attack of list) {
      expect((await run(waiter, attack)).status).toBe(403);
      expect((await run(kitchen, attack)).status).toBe(403);
      expect((await run(visitor, attack)).status).toBe(401);
    }
    expect(await everythingInB()).toEqual(before);
  });

  it('treats a badly formed id as not found', async () => {
    expect((await a('delete', '/dishes/not-an-id')).status).toBe(404);
    expect((await a('get', '/photos/1')).status).toBe(404);
  });
});
