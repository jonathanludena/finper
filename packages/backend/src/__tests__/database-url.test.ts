import { dirname, resolve } from 'node:path';
import { chdir, cwd } from 'node:process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { findRepoRoot, resolveDatabaseUrl } from '../db/database-url.js';

const originalCwd = cwd();
const originalDatabaseUrl = process.env.DATABASE_URL;
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = resolve(backendRoot, '../..');
const expectedDevDbUrl = `file:${resolve(repoRoot, 'dev.db')}`;

afterEach(() => {
  chdir(originalCwd);

  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

describe('database URL resolution', () => {
  it('finds the repo root from source and compiled backend directories', () => {
    expect(findRepoRoot(resolve(backendRoot, 'src/db'))).toBe(repoRoot);
    expect(findRepoRoot(resolve(backendRoot, 'dist/db'))).toBe(repoRoot);
  });

  it('resolves file:./dev.db to the repo-root database from the repo root cwd', () => {
    chdir(repoRoot);

    expect(resolveDatabaseUrl('file:./dev.db')).toBe(expectedDevDbUrl);
  });

  it('resolves file:./dev.db to the same repo-root database from the backend package cwd', () => {
    chdir(backendRoot);

    expect(resolveDatabaseUrl('file:./dev.db')).toBe(expectedDevDbUrl);
  });

  it('leaves in-memory SQLite URLs unchanged', () => {
    expect(resolveDatabaseUrl('file::memory:')).toBe('file::memory:');
  });

  it('keeps Drizzle config consistent with the backend runtime resolver', async () => {
    process.env.DATABASE_URL = 'file:./dev.db';

    const { default: drizzleConfig } = await import('../../drizzle.config.js');

    expect(drizzleConfig.dbCredentials.url).toBe(resolveDatabaseUrl());
    expect(drizzleConfig.dbCredentials.url).toBe(expectedDevDbUrl);
  });
});
