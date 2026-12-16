import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'packages/**', 'engines/**', 'apps/**'],
    testTimeout: 90_000,
    hookTimeout: 90_000,
    // Do not pick up vitest.workspace.ts
    workspace: undefined,
  },
});
