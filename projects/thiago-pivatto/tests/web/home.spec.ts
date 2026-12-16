import { test, expect } from '@playwright/test';

test.describe('thiagopivatto.com', () => {
  test('home loads with brand signals', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Pivatto/i);
    await expect(page.getByText(/Thiago/i).first()).toBeVisible();
  });

  test('home responds with successful navigation', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response?.ok()).toBeTruthy();
    await expect(page).toHaveURL(/thiagopivatto\.com/i);
  });
});
