import { test, expect } from '@playwright/test';

test.describe('httpbin.org web', () => {
  test('landing page loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/httpbin/i);
  });
});
