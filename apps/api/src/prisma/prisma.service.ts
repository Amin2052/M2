import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client.js";
import { ENV } from "../config/env.provider.js";
import type { AppEnv } from "../config/env.js";

/**
 * Single Prisma client for the process. Prisma 7 talks to PostgreSQL through a
 * driver adapter, so `DATABASE_URL` must be present at runtime. The generated
 * client comes from `prisma generate` at build time and is not committed.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(ENV) env: AppEnv) {
    super({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl(env) }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

function requireDatabaseUrl(env: AppEnv): string {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to start the API");
  }
  return env.DATABASE_URL;
}
