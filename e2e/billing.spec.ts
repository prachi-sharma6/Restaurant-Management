import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { guestAddress, openAs, phone, problems } from './helpers.js';

test('a bill gets GST and a discount, and ends up in the reports', async ({
  browser,
}) => {
  const admin = await openAs(browser, 'admin@coastal.example.com');
  const kitchen = await openAs(browser, 'kitchen@coastal.example.com');
  const waiter = await openAs(browser, 'waiter@coastal.example.com', phone);
  const guest = await (await browser.newContext(phone)).newPage();
  await guest.goto(await guestAddress(admin, 'T1'));
  await guest.getByRole('button', { name: /^Add / }).first().click();
  await guest.getByRole('button', { name: /View order/ }).click();
  await expect(guest.getByText('5% GST is added on the bill.')).toBeVisible();
  await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
  await expect(guest.getByText('CGST 2.5%')).toBeVisible();

  await kitchen.getByRole('button', { name: 'Start cooking' }).click();
  await kitchen.getByRole('button', { name: 'Ready to serve' }).click();
  await waiter.getByRole('button', { name: 'Mark as served' }).click();

  // A waiter gives a little, the admin gives more, and everyone sees it at once.
  await waiter.getByRole('button', { name: 'Bill and payment for T1' }).click();
  await waiter.getByRole('button', { name: 'Give a discount' }).click();
  await waiter.getByLabel('Discount in %').fill('10');
  await waiter.getByLabel('Reason').fill('Regular guest');
  await waiter.getByRole('button', { name: 'Apply discount' }).click();
  await expect(guest.getByText('Discount 10%')).toBeVisible();
  await admin.goto('/admin/billing');
  await admin.getByRole('button', { name: 'Discount for T1' }).click();
  await admin.getByLabel('Discount in %').fill('50');
  expect(await problems(admin), 'discount dialog').toEqual([]);
  await admin.getByRole('button', { name: 'Apply discount' }).click();
  await expect(waiter.getByText('Discount 50%')).toBeVisible();
  expect(await problems(waiter), 'payment dialog').toEqual([]);

  await waiter.getByLabel('Card').check();
  await waiter.getByRole('button', { name: 'Payment received' }).click();
  await waiter.getByRole('link', { name: 'Show the receipt' }).click();
  await expect(waiter.getByText('Tax invoice')).toBeVisible();
  await expect(waiter.getByText('Paid by Card')).toBeVisible();
  expect(await problems(waiter), 'receipt').toEqual([]);

  // The admin's list updated by itself, and the settings can be opened.
  const receipt = admin.getByRole('link', { name: /^Receipt \d{4}-\d{2}\/\d{4}/ });
  await expect(receipt).toBeVisible();
  const number = (await receipt.getAttribute('aria-label'))!.replace('Receipt ', '');
  await admin.getByRole('button', { name: 'GST and bill settings' }).click();
  expect(await problems(admin), 'settings dialog').toEqual([]);
  await admin.getByLabel('GSTIN').fill('32AAAAA0000A1ZA');
  await admin.getByRole('button', { name: 'Save' }).click();
  await expect(admin.getByRole('alert')).toContainText('typing mistake');

  await admin.goto('/admin/reports');
  await expect(admin.getByRole('heading', { name: 'Best sellers' })).toBeVisible();
  const downloading = admin.waitForEvent('download');
  await admin.getByRole('link', { name: 'Download the bills for Excel' }).click();
  const file = await readFile(await (await downloading).path(), 'utf8');
  expect(file).toContain(number);
});
