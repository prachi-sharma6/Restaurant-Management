import AxeBuilder from '@axe-core/playwright';
import { type Browser, type Page, test as base } from '@playwright/test';
import { DEMO_PASSWORD } from '../api/src/db/sample-data.js';

/** Closes every device after its test. Left open, they fill the memory and slow later tests. */
export const test = base.extend<{ closeDevices: void }>({
  closeDevices: [
    async ({ browser }, use) => {
      await use();
      await Promise.all(browser.contexts().map((context) => context.close()));
    },
    { auto: true },
  ],
});

export const phone = { viewport: { width: 375, height: 812 }, hasTouch: true };

/** A separate browser profile, like another person's device. */
export async function openAs(browser: Browser, email: string, options = {}) {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Sign out' }).waitFor();
  return page;
}

/** The address in a table's QR code, taken from the page where admins print it. */
export async function guestAddress(admin: Page, table: string) {
  await admin.goto('/admin/codes');
  const card = admin
    .getByRole('listitem')
    .filter({ has: admin.getByRole('heading', { name: table, exact: true }) });
  return (await card
    .getByRole('link', { name: 'Open as a guest' })
    .getAttribute('href'))!;
}

/** Accessibility problems that can be found automatically. */
export const problems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(' ')}`,
  );
};
