import { expect, test } from '@playwright/test';

// smoke.yml expects 2 passed and 1 skipped.
test('has a title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Vitest app');
});

test('renders the sum', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#sum')).toHaveText('3');
});

test.skip('is reported as skipped', () => {});
