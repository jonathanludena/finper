import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from './schema.js';

const url = process.env.DATABASE_URL ?? 'file:./dev.db';

export const sqlite = createClient({ url });
export const db = drizzle(sqlite, { schema });

export type DB = typeof db;
