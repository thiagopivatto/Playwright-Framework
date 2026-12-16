import { test, expect } from '@playwright/test';

/**
 * Companion API checks for the thiago-pivatto project
 * (API base configured as httpbin in .uqe/config.yaml).
 */
test.describe('thiago-pivatto API companion (httpbin)', () => {
  test.use({ baseURL: 'https://httpbin.org' });

  test('GET /get is healthy', async ({ request }) => {
    const response = await request.get('/get');
    expect(response.status()).toBe(200);
  });
});
