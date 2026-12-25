import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Migrations require a direct connection (port 5432 or session pooler), not a transaction pooler.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});
