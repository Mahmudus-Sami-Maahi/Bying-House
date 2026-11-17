// Prisma CLI configuration (Prisma ORM 7.10+ reads `prisma7.config.ts`).
// The CLI loads `.env` for local development; in containers DATABASE_URL
// comes from the environment.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Reference data only (roles, menus, page rows). Needs `npm run build` first.
    seed: 'node dist/scripts/db-seed.js',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
