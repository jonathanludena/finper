import type { Config } from 'drizzle-kit';
import { loadRootEnv, resolveDatabaseUrl } from './src/db/database-url.js';

loadRootEnv();

export default {
  dialect: 'turso',
  schema: './src/db/schema.ts',
  out: './migrations',
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
} satisfies Config;
