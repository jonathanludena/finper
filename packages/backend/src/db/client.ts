import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { loadRootEnv, resolveDatabaseUrl } from './database-url.js';
import * as schema from './schema.js';

loadRootEnv();

const url = resolveDatabaseUrl();

export const sqlite = createClient({ url });
export const db = drizzle(sqlite, { schema });

export type DB = typeof db;
