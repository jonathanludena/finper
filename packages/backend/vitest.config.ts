import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Point @finper/shared to its TypeScript source during tests
      // so we don't need to build the shared package first.
      '@finper/shared': path.resolve(__dirname, '../shared/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    // Each test file gets its own fresh module scope
    // so DATABASE_URL overrides don't bleed between files
    pool: 'forks',
  },
});
