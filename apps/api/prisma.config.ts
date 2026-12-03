import { defineConfig, env } from "prisma/config";

/**
 * Prisma 7 configuration. Connection URLs live here (not in schema.prisma),
 * and the CLI does not load .env automatically: export DATABASE_URL or pass it
 * inline before running migrate/validate commands.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
