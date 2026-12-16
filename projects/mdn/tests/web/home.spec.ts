import { test, expect } from '@playwright/test';

test.describe('MDN Web Docs', () => {
  test('home loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/MDN/i);
    await expect(page).toHaveURL(/mozilla\.org/i);
  });

  test('page is scrollable', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollBy(0, 600));
    await expect(page.locator('body')).toBeVisible();
  });
});
