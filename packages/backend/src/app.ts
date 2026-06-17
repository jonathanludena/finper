import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import corsPlugin from './plugins/cors.js';
import dbPlugin from './plugins/db.js';
import { budgetRoutes } from './routes/budget.js';
import { debtRoutes } from './routes/debts.js';
import { simulateRoutes } from './routes/simulate.js';

/**
 * Factory function that builds and configures the Fastify application.
 * Exported so tests can call buildApp() with an in-memory database.
 */
export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify(opts);

  // Plugins
  await app.register(corsPlugin);
  await app.register(dbPlugin);

  // Routes under /api prefix
  await app.register(async (api) => {
    await api.register(budgetRoutes);
    await api.register(debtRoutes);
    await api.register(simulateRoutes);
  }, { prefix: '/api' });

  return app;
}
