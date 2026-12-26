import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import { guestAddress, openAs, phone } from './helpers.js';

/**
 * Plays part of an evening on fresh sample data and saves the pictures in the README.
 * Run it again after a design change: npm run screenshots
 */
const PORT = 4175;
const FOLDER = 'docs/screenshots';
const baseURL = `http://localhost:${PORT}`;
const onPhone = { ...phone, baseURL, deviceScaleFactor: 2 };
const onDesktop = {
  baseURL,
  deviceScaleFactor: 2,
  viewport: { width: 1100, height: 812 },
};

const server = spawn(process.execPath, ['--import', 'tsx', 'e2e/start-server.ts'], {
  env: { ...process.env, E2E_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const browser = await chromium.launch({
  channel: process.platform === 'win32' ? 'msedge' : undefined,
});

const save = async (name: string, image: Buffer) => {
  await sharp(image).webp({ quality: 88 }).toFile(`${FOLDER}/${name}.webp`);
};
const picture = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ animations: 'disabled' });
};

/** Puts the guest's phone and the kitchen's screen next to each other. */
async function sideBySide(left: Buffer, right: Buffer) {
  const [a, b] = await Promise.all([sharp(left).metadata(), sharp(right).metadata()]);
  const space = 64;
  return sharp({
    create: {
      width: a.width + b.width + space * 3,
      height: Math.max(a.height, b.height) + space * 2,
      channels: 3,
      background: '#e9e2d3',
    },
  })
    .composite([
      { input: left, left: space, top: space },
      { input: right, left: a.width + space * 2, top: space },
    ])
    .png()
    .toBuffer();
}

try {
  await new Promise<void>((ready, fail) => {
    server.stdout.on('data', (text) => String(text).includes('ready') && ready());
    server.once('exit', () => fail(new Error('The test server stopped.')));
  });
  await mkdir(FOLDER, { recursive: true });

  const admin = await openAs(browser, 'admin@saffron.example.com', onDesktop);
  const kitchen = await openAs(browser, 'kitchen@saffron.example.com', onDesktop);
  const waiter = await openAs(browser, 'waiter@saffron.example.com', onPhone);

  const order = async (table: string, dishes: string[], note = '') => {
    const guest = await (await browser.newContext(onPhone)).newPage();
    await guest.goto(await guestAddress(admin, table));
    for (const dish of dishes) {
      await guest.getByRole('button', { name: `Add ${dish}` }).click();
    }
    await guest.getByRole('button', { name: /View order/ }).click();
    if (note) await guest.getByLabel(/Note for the kitchen/).fill(note);
    await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
    await guest.getByText('Sent to the kitchen').waitFor();
    return guest;
  };
  const ticket = (table: string) =>
    kitchen.getByRole('article', { name: `Table ${table}, order 1` });

  // T4 is ready, T1 is being cooked, and T2 and T3 have just ordered.
  await order('T4', ['Kadhai Paneer', 'Tandoori Roti', 'Gulab Jamun']);
  await ticket('T4').getByRole('button', { name: 'Start cooking' }).click();
  await ticket('T4').getByRole('button', { name: 'Ready to serve' }).click();
  const guest = await order('T1', ['Palak Paneer', 'Butter Naan'], 'Less spicy');
  await ticket('T1').getByRole('button', { name: 'Start cooking' }).click();
  await order('T2', ['Dal Makhani', 'Tandoori Roti']);
  await order('T3', ['Malai Kofta', 'Butter Naan', 'Paneer Tikka']);

  await guest.getByText('Being cooked').waitFor();
  await ticket('T3').waitFor();
  await waiter.getByText('Ready to serve').waitFor();
  await save(
    'live-order',
    await sideBySide(await picture(guest), await picture(kitchen)),
  );

  // The waiter's page is long, so show the table that needs them.
  const ready = waiter.getByText('Ready to serve');
  await ready.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await save('waiter', await picture(waiter));

  const visitor = await (await browser.newContext(onPhone)).newPage();
  await visitor.goto('/book/saffron-court');
  const date = visitor.getByLabel('Date');
  await date.fill((await date.getAttribute('max'))!);
  await visitor.getByText('7:30 pm').click();
  await visitor.getByLabel('Your name').fill('Meera Iyer');
  await visitor.getByLabel('Phone number').fill('98765 43210');
  await visitor.evaluate(() => window.scrollTo(0, 0));
  await save('reservation', await picture(visitor));

  await admin.goto('/admin/menu');
  await admin.getByRole('heading', { name: 'Mains' }).waitFor();
  await save('menu', await picture(admin));
  console.log(`Saved in ${FOLDER}.`);
} finally {
  await browser.close();
  server.kill();
}
