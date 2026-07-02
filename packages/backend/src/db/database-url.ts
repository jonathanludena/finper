import { config as loadDotenv } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = dirname(fileURLToPath(import.meta.url));

function isRepoRoot(candidate: string): boolean {
  const packageJsonPath = resolve(candidate, 'package.json');

  if (!existsSync(packageJsonPath)) {
    return false;
  }

  try {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
      name?: string;
      workspaces?: unknown;
    };

    return packageJson.name === 'finper' && Array.isArray(packageJson.workspaces);
  } catch {
    return false;
  }
}

export function findRepoRoot(startDir = moduleDir): string {
  let current = resolve(startDir);

  while (true) {
    if (isRepoRoot(current)) {
      return current;
    }

    const parent = dirname(current);
    if (parent === current) {
      throw new Error(`Unable to find finper repo root from ${startDir}`);
    }

    current = parent;
  }
}

const repoRoot = findRepoRoot();

export function loadRootEnv(): void {
  loadDotenv({ path: resolve(repoRoot, '.env') });
}

export function resolveDatabaseUrl(databaseUrl = process.env.DATABASE_URL): string {
  const url = databaseUrl ?? 'file:./dev.db';

  if (!url.startsWith('file:')) {
    return url;
  }

  const filePath = url.slice('file:'.length);

  if (filePath.startsWith(':') || isAbsolute(filePath)) {
    return url;
  }

  return `file:${resolve(repoRoot, filePath)}`;
}
