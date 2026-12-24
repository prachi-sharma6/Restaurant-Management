import { spawn } from 'node:child_process';
import { availableParallelism, cpus } from 'node:os';
import { existsSync } from 'node:fs';
import { createDatabase } from '../api/src/db/client.js';
import { testDatabaseUrl } from '../api/src/db/test-database.js';

/**
 * Measures ordering on this computer, then checks in the database that nothing was lost,
 * doubled or numbered wrongly. The numbers describe this computer, not a hosted server.
 */
const TABLES = 100;
const ORDERS_PER_TABLE = 10;
const AT_ONCE = 50;
const PORT = 4174;
const base = `http://localhost:${PORT}/api`;

if (existsSync('api/.env')) process.loadEnvFile('api/.env');
const server = spawn(process.execPath, ['--import', 'tsx', 'e2e/start-server.ts'], {
  env: { ...process.env, E2E_PORT: String(PORT), LOAD_TABLES: String(TABLES) },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const db = createDatabase(testDatabaseUrl(), 'e2e');

const percentile = (values: number[], share: number) =>
  values.toSorted((a, b) => a - b)[Math.ceil(values.length * share) - 1]!;
const show = (name: string, values: number[]) =>
  console.log(
    `${name}: median ${percentile(values, 0.5).toFixed(0)} ms, ` +
      `p95 ${percentile(values, 0.95).toFixed(0)} ms, ` +
      `slowest ${Math.max(...values).toFixed(0)} ms`,
  );

try {
  await new Promise<void>((ready, fail) => {
    server.stdout.on('data', (text) => String(text).includes('ready') && ready());
    server.once('exit', () => fail(new Error('The test server stopped.')));
  });

  const tables = await db.diningTable.findMany({
    where: { label: { startsWith: 'Load ' } },
    select: { id: true, qrToken: true, restaurantId: true },
  });
  const dish = await db.menuItem.findFirstOrThrow({
    where: { restaurantId: tables[0]!.restaurantId },
  });
  const newOrder = () =>
    JSON.stringify({
      clientKey: crypto.randomUUID(),
      totalPaise: dish.pricePaise * 2,
      items: [{ dishId: dish.id, quantity: 2 }],
    });
  const send = async (qrToken: string, body: string) => {
    const start = performance.now();
    const res = await fetch(`${base}/guest/${qrToken}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    await res.arrayBuffer();
    return { status: res.status, ms: performance.now() - start };
  };

  // 1. Many tables ordering at once. Every order is sent twice, like an impatient double tap.
  const waiting = Array.from({ length: ORDERS_PER_TABLE }, () => tables).flat();
  const times: number[] = [];
  const statuses: Record<number, number> = {};
  const start = performance.now();
  await Promise.all(
    Array.from({ length: AT_ONCE / 2 }, async () => {
      for (let table = waiting.pop(); table; table = waiting.pop()) {
        const body = newOrder();
        const { qrToken } = table;
        for (const { status, ms } of await Promise.all([
          send(qrToken, body),
          send(qrToken, body),
        ])) {
          times.push(ms);
          statuses[status] = (statuses[status] ?? 0) + 1;
        }
      }
    }),
  );
  const seconds = (performance.now() - start) / 1000;

  // 2. How soon a waiting page hears about one order.
  const live: number[] = [];
  // A table of its own, because the others have reached their order limit.
  const listener = await db.diningTable.findFirstOrThrow({
    where: {
      restaurantId: tables[0]!.restaurantId,
      NOT: { label: { startsWith: 'Load ' } },
    },
  });
  const stream = await fetch(`${base}/guest/${listener.qrToken}/live`);
  const reader = stream.body!.getReader();
  await reader.read();
  for (let count = 0; count < 20; count++) {
    const sent = performance.now();
    const [{ status }] = await Promise.all([
      send(listener.qrToken, newOrder()),
      reader.read().then(() => live.push(performance.now() - sent)),
    ]);
    if (status !== 201) throw new Error(`A live order was refused: ${status}`);
  }
  await reader.cancel();

  // 3. The truth, from the database.
  const bills = await db.bill.findMany({
    where: { tableLabel: { startsWith: 'Load ' } },
    select: { orders: { orderBy: { number: 'asc' }, include: { items: true } } },
  });
  const isRight = ({ orders }: (typeof bills)[number]) =>
    orders.length === ORDERS_PER_TABLE &&
    orders.every(
      ({ number, items }, index) => number === index + 1 && items.length === 1,
    );
  const allRight = bills.length === TABLES && bills.every(isRight);

  const { model } = cpus()[0]!;
  console.log(`\nComputer: ${model.trim()}, ${availableParallelism()} threads`);
  console.log(
    `${times.length} requests for ${TABLES * ORDERS_PER_TABLE} orders, ${AT_ONCE} at once, ` +
      `in ${seconds.toFixed(1)} s (${(times.length / seconds).toFixed(0)} per second)`,
  );
  console.log(`Answers: ${JSON.stringify(statuses)}`);
  show('Placing an order', times);
  show('Live signal after sending', live);
  console.log(
    allRight
      ? 'Every order was saved exactly once, on one bill per table, numbered in turn.'
      : 'PROBLEM: orders are missing, doubled or numbered wrongly.',
  );
  const expected = TABLES * ORDERS_PER_TABLE;
  if (!allRight || statuses[201] !== expected || statuses[200] !== expected) {
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
  server.kill();
}
