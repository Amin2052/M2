import { defineConfig } from "prisma/config";

/**
 * Prisma 7 configuration. Connection URLs live here (not in schema.prisma).
 *
 * `prisma generate` needs a syntactically valid URL but never connects, so a
 * placeholder keeps client generation working in CI and on a fresh checkout.
 * Every command that actually touches a database — `migrate deploy`, `db seed`,
 * `studio` — still needs the real `DATABASE_URL` and fails loudly without it.
 */
const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
