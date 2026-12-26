import { expect } from '@playwright/test';
import { guestAddress, openAs, phone, problems, test } from './helpers.js';

// The test server uses a pretend payment service, which says every payment arrived.
test('a guest asks for ideas, pays online and writes a review', async ({ browser }) => {
  const admin = await openAs(browser, 'admin@coastal.example.com');
  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto(await guestAddress(admin, 'T1'));

  await guest.getByLabel('What do you feel like eating?').fill('something under 400');
  await guest.getByRole('button', { name: 'Suggest dishes' }).click();
  await expect(guest.getByText('Matched with the words on our menu.')).toBeVisible();
  expect(await problems(guest), 'suggestions').toEqual([]);
  await guest.getByRole('button', { name: /^Add / }).first().click();
  await guest.getByRole('button', { name: /View order/ }).click();
  await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
  await expect(guest.getByText('Sent to the kitchen')).toBeVisible();
  await expect(guest.getByRole('button', { name: /online/ })).toHaveCount(0);

  const kitchen = await openAs(browser, 'kitchen@coastal.example.com');
  await kitchen.getByRole('button', { name: 'Start cooking' }).click();
  await kitchen.getByRole('button', { name: 'Ready to serve' }).click();
  const waiter = await openAs(browser, 'waiter@coastal.example.com');
  await waiter.getByRole('button', { name: 'Mark as served' }).click();

  const pay = guest.getByRole('button', { name: /^Pay ₹.* online$/ });
  await expect(pay).toBeVisible();
  expect(await problems(guest), 'bill').toEqual([]);
  await pay.click();
  await expect(guest.getByText(/We have your payment of ₹/)).toBeVisible();
  // Nobody closed the bill by hand.
  await expect(waiter.getByRole('button', { name: /Bill and payment/ })).toHaveCount(0);

  await guest.locator('label', { hasText: '4 stars' }).click();
  await guest.getByLabel(/What should others know/).fill('A lovely curry.');
  expect(await problems(guest), 'review form').toEqual([]);
  await guest.getByRole('button', { name: 'Send review' }).click();
  await expect(guest.getByText('Thank you for your review.')).toBeVisible();

  await guest.goto('/r/coastal-leaf');
  const said = guest.getByRole('listitem').filter({ hasText: 'A lovely curry.' });
  await expect(said).toBeVisible();
  expect(await problems(guest), 'restaurant page').toEqual([]);

  await admin.goto('/admin/reviews');
  await admin.getByRole('button', { name: 'Hide comment' }).click();
  await expect(admin.getByText('Hidden from your page')).toBeVisible();
  expect(await problems(admin), 'reviews page').toEqual([]);
  await guest.reload();
  await expect(guest.getByText('4 from 1 review')).toBeVisible();
  await expect(said).toHaveCount(0);

  await admin.goto('/admin/reports');
  await expect(admin.getByText('Online payment, 1 bill')).toBeVisible();
});
