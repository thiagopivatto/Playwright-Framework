import { test, expect } from '@playwright/test';

test.describe('httpbin.org API', () => {
  test('GET /get returns 200 and url echo', async ({ request }) => {
    const response = await request.get('/get');
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(String(body.url)).toContain('/get');
  });

  test('GET /status/200 returns 200', async ({ request }) => {
    const response = await request.get('/status/200');
    expect(response.status()).toBe(200);
  });

  test('POST /post echoes json', async ({ request }) => {
    const payload = { framework: 'universal-qe', ok: true };
    const response = await request.post('/post', { data: payload });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.json).toMatchObject(payload);
  });
});
