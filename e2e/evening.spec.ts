import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { guestAddress, openAs, phone, problems } from './helpers.js';

test('an order goes from a phone to the kitchen, the waiter and the bill', async ({
  browser,
}) => {
  const admin = await openAs(browser, 'admin@saffron.example.com');
  const kitchen = await openAs(browser, 'kitchen@saffron.example.com');
  const waiter = await openAs(browser, 'waiter@saffron.example.com', phone);
  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto(await guestAddress(admin, 'T1'));

  await guest.getByRole('button', { name: 'Add Butter Chicken' }).click();
  await guest.getByRole('button', { name: 'Add Butter Naan' }).click();
  await guest.getByRole('button', { name: 'One more Butter Naan' }).click();
  // The choice survives closing and opening the page by accident.
  await guest.reload();
  await guest.getByRole('button', { name: /View order \(3 dishes\)/ }).click();
  await guest.getByLabel(/Note for the kitchen/).fill('Less spicy');
  await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
  await expect(guest.getByText('Sent to the kitchen')).toBeVisible();

  // Nobody reloads a page from here on. Everything arrives live.
  const ticket = kitchen.getByRole('article', { name: 'Table T1, order 1' });
  await expect(ticket).toContainText('2 ×Butter Naan');
  await expect(ticket).toContainText('Less spicy');
  await ticket.getByRole('button', { name: 'Start cooking' }).click();
  await expect(guest.getByText('Being cooked')).toBeVisible();
  await ticket.getByRole('button', { name: 'Ready to serve' }).click();
  await expect(guest.getByText('On its way to you')).toBeVisible();

  await waiter.getByRole('button', { name: 'Mark as served' }).click();
  await expect(guest.getByText('Served', { exact: true })).toBeVisible();
  await expect(ticket).toBeHidden();
  await waiter.getByRole('button', { name: 'Bill and payment for T1' }).click();
  await waiter.getByLabel('UPI').check();
  await waiter.getByRole('button', { name: 'Payment received' }).click();
  await expect(waiter.getByText('Free, 2 seats')).toBeVisible();
  await expect(guest.getByText('Your orders')).toBeHidden();

  await admin.goto('/admin');
  await expect(admin.getByText('Bills paid today').locator('..')).toContainText('1');
});

test('menu changes reach guests who are already reading it', async ({ browser }) => {
  const admin = await openAs(browser, 'admin@saffron.example.com');
  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto(await guestAddress(admin, 'T2'));
  await expect(guest.getByRole('heading', { name: 'Starters' })).toBeVisible();

  await admin.getByRole('link', { name: 'Menu' }).click();
  await admin.getByRole('button', { name: 'Add dish to Starters' }).click();
  await admin.getByLabel('Name').fill('Samosa');
  await admin.getByLabel('Price in ₹').fill('49.50');
  await admin.getByRole('radio', { name: 'Veg', exact: true }).check();
  const photo = sharp({
    create: { width: 1200, height: 900, channels: 3, background: '#c98a3a' },
  });
  await admin.getByLabel(/^Photo/).setInputFiles({
    name: 'samosa.png',
    mimeType: 'image/png',
    buffer: await photo.png().toBuffer(),
  });
  await admin.getByRole('button', { name: 'Save' }).click();

  const dish = guest.getByRole('listitem').filter({ hasText: 'Samosa' });
  await expect(dish).toContainText('₹49.50');
  await dish.scrollIntoViewIfNeeded();
  await expect
    .poll(() => dish.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1000);

  await admin.getByRole('switch', { name: 'Samosa is available' }).click();
  await expect(dish).toContainText('Sold out');
});

test('turning an account off ends the shift at once', async ({ browser }) => {
  const admin = await openAs(browser, 'admin@coastal.example.com');
  const waiter = await openAs(browser, 'waiter@coastal.example.com');
  await admin.getByRole('link', { name: 'Staff' }).click();
  const person = admin.getByRole('listitem').filter({ hasText: 'waiter@coastal' });
  await person.getByRole('switch').click();
  await expect(person).toContainText('Turned off');

  await waiter.reload();
  await expect(waiter.getByRole('heading', { name: 'Staff sign in' })).toBeVisible();
});

test('two people want the last table, and only one gets it', async ({ browser }) => {
  // Coastal Leaf has a single largest table.
  const open = async () => {
    const page = await (await browser.newContext(phone)).newPage();
    await page.goto('/book/coastal-leaf');
    const people = page.getByLabel('How many people');
    await people.waitFor();
    await people.selectOption({ index: (await people.locator('option').count()) - 1 });
    const date = page.getByLabel('Date');
    await date.fill((await date.getAttribute('max'))!);
    await page.getByText('7:00 pm').click();
    await page.getByLabel('Your name').fill('Meera Iyer');
    await page.getByLabel('Phone number').fill('98765 43210');
    return page;
  };
  const [first, second] = [await open(), await open()];
  await first.getByRole('button', { name: /^Book .*7:00 pm/ }).click();
  await expect(
    first.getByRole('heading', { name: 'Your table is booked' }),
  ).toBeVisible();
  expect(await problems(first), 'reservation page').toEqual([]);

  await second.getByRole('button', { name: /^Book .*7:00 pm/ }).click();
  await expect(second.getByRole('alert')).toContainText('has just been taken');
  await expect(second.getByText('7:00 pm')).toBeHidden();

  const admin = await openAs(browser, 'admin@coastal.example.com');
  await admin.getByRole('link', { name: 'Reservations' }).click();
  await expect(admin.getByText('Meera Iyer')).toBeVisible();

  // The admin's page follows live when the guest cancels.
  await first.getByRole('button', { name: 'Cancel reservation' }).click();
  await first.getByRole('button', { name: 'Yes, cancel my reservation' }).click();
  await expect(first.getByText('This reservation is cancelled.')).toBeVisible();
  await expect(admin.getByText('Nobody has booked yet.')).toBeVisible();
});
