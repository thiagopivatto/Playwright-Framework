import { test, expect } from '@playwright/test';

test.describe('example.com', () => {
  test('home page loads with Example Domain title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Example Domain/i);
    await expect(page).toHaveURL(/example\.com/i);
  });

  test('home shows documentation example notice', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByText(/documentation examples/i).first(),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Learn more/i })).toBeVisible();
  });
});
