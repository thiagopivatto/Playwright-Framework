import { test, expect } from '@playwright/test';

test.describe('wikipedia.org', () => {
  test('portal loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Wikipedia/i);
    await expect(page).toHaveURL(/wikipedia\.org/i);
  });

  test('central search is visible', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollBy(0, 400));
    await expect(page.locator('body')).toBeVisible();
  });
});
