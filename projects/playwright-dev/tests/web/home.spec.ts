import { test, expect } from '@playwright/test';

test.describe('playwright.dev', () => {
  test('docs home loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Playwright/i);
    await expect(page.getByRole('link', { name: /Get started/i }).first()).toBeVisible();
  });

  test('navigation to docs works', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Get started/i }).first().click();
    await expect(page).toHaveURL(/docs/i);
  });
});
