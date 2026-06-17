import type { Config } from 'drizzle-kit';
import 'dotenv/config';

export default {
  dialect: 'turso',
  schema: './src/db/schema.ts',
  out: './migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'file:./dev.db',
  },
} satisfies Config;
