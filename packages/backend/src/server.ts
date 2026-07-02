import { buildApp } from './app.js';
import { loadRootEnv } from './db/database-url.js';

loadRootEnv();

const PORT = parseInt(process.env.PORT ?? '3000', 10);

const app = await buildApp({ logger: true });

try {
  await app.listen({ port: PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
