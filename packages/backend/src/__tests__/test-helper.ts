import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';

/**
 * Creates a Fastify instance backed by an in-memory SQLite database.
 * Each call creates a fresh, isolated database.
 */
export async function buildTestApp(): Promise<FastifyInstance> {
  // file::memory: = ephemeral in-memory SQLite (libsql dialect)
  process.env.DATABASE_URL = 'file::memory:';
  const app = await buildApp({ logger: false });
  await app.ready();
  return app;
}
