import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { loadRootEnv, resolveDatabaseUrl } from '../db/database-url.js';
import { runMigrations } from '../db/migrate.js';
import * as schema from '../db/schema.js';
import type { DB } from '../db/client.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: DB;
  }
}

async function dbPlugin(fastify: FastifyInstance): Promise<void> {
  loadRootEnv();

  const url = resolveDatabaseUrl();
  const sqlite = createClient({ url });
  await runMigrations(sqlite);
  const db = drizzle(sqlite, { schema });
  fastify.decorate('db', db);

  fastify.addHook('onClose', async () => {
    sqlite.close();
  });
}

export default fp(dbPlugin);
