import { expect } from '@playwright/test';
import { guestAddress, openAs, phone, problems, test } from './helpers.js';

test('a guest books a room, the manager sees it, and it can be cancelled', async ({
  browser,
}) => {
  const admin = await openAs(browser, 'admin@saffron.example.com');
  await admin.getByRole('link', { name: 'Rooms' }).click();
  await expect(admin.getByRole('heading', { name: 'Room types' })).toBeVisible();

  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto('/stays');
  const date = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  await guest.getByLabel('Check-in').fill(date(9));
  await guest.getByLabel('Check-out').fill(date(11));
  await guest.getByLabel('Bathtub').check();
  await guest.getByRole('button', { name: 'Choose Terrace Suite' }).click();
  await expect(guest.getByText('2 nights × ₹6,800')).toBeVisible();
  expect(await problems(guest), 'booking dialog').toEqual([]);
  await guest.getByLabel('Your name').fill('Kabir Sen');
  await guest.getByLabel('Phone number').fill('98765 43210');
  await guest.getByRole('button', { name: 'Book this room' }).click();
  await expect(guest.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await expect(guest.getByText('₹13,600')).toBeVisible();
  expect(await problems(guest), 'booking page').toEqual([]);

  // Nobody reloads this page.
  const row = admin.getByRole('listitem').filter({ hasText: 'Kabir Sen' });
  await expect(row).toContainText('201');

  // The only suite is taken, so the next visitor cannot choose it.
  const other = await (await browser.newContext()).newPage();
  await other.goto(`/stays?checkIn=${date(10)}&checkOut=${date(12)}&guests=2`);
  await expect(other.getByRole('button', { name: /Choose/ }).first()).toBeVisible();
  await expect(other.getByText('Full on these dates')).toBeVisible();

  await guest.getByRole('button', { name: 'Cancel booking' }).click();
  await guest.getByRole('button', { name: 'Yes, cancel my booking' }).click();
  await expect(guest.getByText('This booking is cancelled.')).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('a hotel guest orders to the room and pays for it', async ({ browser }) => {
  const admin = await openAs(browser, 'admin@saffron.example.com');
  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto('/stays?place=saffron-court');
  await guest.getByRole('button', { name: 'Choose Courtyard Double' }).click();
  await guest.getByLabel('Your name').fill('Tara Menon');
  await guest.getByLabel('Phone number').fill('98765 43219');
  await guest.getByRole('button', { name: 'Book this room' }).click();
  await expect(
    guest.getByRole('link', { name: 'Order food to your room' }),
  ).toBeVisible();
  const room = (await guest.getByText(/, room \d+/).innerText()).match(/\d+$/)![0];

  await guest.goto(await guestAddress(admin, `Room ${room}`));
  await expect(guest.getByRole('heading', { name: `Room ${room}` })).toBeVisible();
  expect(await problems(guest), 'room page').toEqual([]);
  await guest.getByLabel('Last 4 digits').fill('0000');
  await guest.getByRole('button', { name: 'See the menu' }).click();
  await expect(guest.getByRole('alert')).toContainText('don’t match');
  await guest.getByLabel('Last 4 digits').fill('3219');
  await guest.getByRole('button', { name: 'See the menu' }).click();
  await guest.getByRole('button', { name: 'Add Masala Chai' }).click();
  await guest.getByRole('button', { name: /View order/ }).click();
  await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
  await expect(guest.getByText('Sent to the kitchen')).toBeVisible();

  const kitchen = await openAs(browser, 'kitchen@saffron.example.com');
  const ticket = kitchen.getByRole('article', { name: `Room ${room}, order 1` });
  await ticket.getByRole('button', { name: 'Start cooking' }).click();
  await ticket.getByRole('button', { name: 'Ready to serve' }).click();

  const waiter = await openAs(browser, 'waiter@saffron.example.com');
  const card = waiter.getByRole('listitem').filter({
    has: waiter.getByRole('heading', { name: `Room ${room}` }),
  });
  await expect(card).toContainText('Tara Menon');
  await card.getByRole('button', { name: 'Mark as served' }).click();
  expect(await problems(waiter), 'waiter page').toEqual([]);
  await waiter.getByRole('button', { name: `Bill and payment for Room ${room}` }).click();
  await waiter.getByLabel('UPI').check();
  await waiter.getByRole('button', { name: 'Payment received' }).click();
  await expect(waiter.getByText('starts a new bill')).toBeVisible();
  await expect(guest.getByText('Your orders')).toBeHidden();
});

test('a waiter finds dishes by typing, and the kitchen gets the order', async ({
  browser,
}) => {
  const kitchen = await openAs(browser, 'kitchen@saffron.example.com');
  const waiter = await openAs(browser, 'waiter@saffron.example.com', phone);
  await waiter.getByRole('button', { name: 'Take an order for T2' }).click();
  const search = waiter.getByLabel('Search the menu');
  await search.fill('dm');
  await search.press('Enter');
  await search.fill('naan');
  expect(await problems(waiter), 'order dialog').toEqual([]);
  await waiter.getByRole('button', { name: /Butter Naan/ }).click();
  await waiter.getByRole('button', { name: 'One more Butter Naan' }).click();
  await waiter.getByLabel(/Note for the kitchen/).fill('Taken by the waiter');
  await waiter.getByRole('button', { name: 'Send to the kitchen' }).click();
  const ticket = kitchen.getByRole('listitem').filter({ hasText: 'Taken by the waiter' });
  await expect(ticket.first()).toContainText('T2');
});

test('a manager adds a dish from a suggestion', async ({ browser }) => {
  const admin = await openAs(browser, 'admin@saffron.example.com');
  await admin.goto('/admin/menu');
  await admin.getByRole('button', { name: 'Add dish to Mains' }).click();
  await admin.getByLabel('Name').fill('bain');
  await admin.getByRole('button', { name: 'Baingan Bharta' }).click();
  await expect(admin.getByLabel(/Description/)).toHaveValue(/aubergine/);
  await admin.getByLabel('Price in ₹').fill('279');
  expect(await problems(admin), 'dish dialog').toEqual([]);
  await admin.getByRole('button', { name: 'Save' }).click();
  await expect(admin.getByRole('heading', { name: 'Baingan Bharta' })).toBeVisible();
});
