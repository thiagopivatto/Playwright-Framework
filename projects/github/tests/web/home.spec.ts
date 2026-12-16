import { test, expect } from '@playwright/test';

test.describe('github.com', () => {
  test('home page loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/GitHub/i);
    await expect(page).toHaveURL(/github\.com/i);
  });
});

test.describe('api.github.com', () => {
  test('root API responds 200', async ({ request }) => {
    const response = await request.get('https://api.github.com/');
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('current_user_url');
  });
});
