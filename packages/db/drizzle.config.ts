import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined || databaseUrl === '') {
  throw new Error('DATABASE_URL is not set.');
}

export default defineConfig({
  out: './drizzle',
  schema: ['./src/schema.ts', './src/auth-schema.ts'],
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
});
