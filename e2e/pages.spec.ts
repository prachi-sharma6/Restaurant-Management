import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { guestAddress, openAs, phone } from './helpers.js';

const problems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(' ')}`,
  );
};
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const staffPages = {
  'super@example.com': ['/platform'],
  'admin@saffron.example.com': [
    '/admin',
    '/admin/menu',
    '/admin/tables',
    '/admin/codes',
    '/admin/staff',
  ],
  'waiter@saffron.example.com': ['/waiter'],
  'kitchen@saffron.example.com': ['/kitchen'],
};

const check = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.getByText('Loading…')).toBeHidden();
  expect(await problems(page), path).toEqual([]);
  expect(await sideways(page), path).toBeLessThanOrEqual(0);
};

// Each page is checked for accessibility and must not scroll sideways.
for (const [device, options] of Object.entries({ phone, desktop: {} })) {
  test.describe(`On a ${device}`, () => {
    // Runs first, so the kitchen and waiter pages below have an order to show.
    test('the guest pages work for everyone', async ({ browser }) => {
      const admin = await openAs(browser, 'admin@saffron.example.com', options);
      const address = await guestAddress(admin, device === 'phone' ? 'T3' : 'T4');
      const guest = await (await browser.newContext(options)).newPage();
      await guest.goto(address);
      await guest.getByRole('button', { name: 'Add Dal Makhani' }).click();
      await guest.getByRole('button', { name: /View order/ }).click();
      expect(await problems(guest), 'order dialog').toEqual([]);
      await guest.getByRole('button', { name: 'Send to the kitchen' }).click();
      await expect(guest.getByText('Sent to the kitchen')).toBeVisible();
      for (const path of [address, '/login', '/status']) await check(guest, path);
    });

    for (const [email, paths] of Object.entries(staffPages)) {
      test(`the pages of ${email} work for everyone`, async ({ browser }) => {
        const page = await openAs(browser, email, options);
        for (const path of paths) await check(page, path);
        if (paths.includes('/admin/menu')) {
          await page.goto('/admin/menu');
          await page.getByRole('button', { name: 'Edit Dal Makhani' }).click();
          expect(await problems(page), 'dish dialog').toEqual([]);
        }
      });
    }
  });
}
