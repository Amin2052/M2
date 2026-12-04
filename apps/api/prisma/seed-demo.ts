import { PrismaPg } from "@prisma/adapter-pg";

import { demoSeedRefusal } from "../src/catalog/demo-catalog.js";
import { runDemoSeed } from "../src/catalog/demo-seed.js";
import { PrismaClient } from "../src/generated/prisma/client.js";

/**
 * Demo catalog seed for local storefront review. Never runs by default:
 *
 *   SEED_DEMO_CATALOG=yes npm run prisma:seed:demo -w @bd/api
 *
 * It refuses outright with NODE_ENV=production. The products it writes say
 * "(demo)" in their names; delete them from the admin panel before launch.
 */
const refusal = demoSeedRefusal(process.env);
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required to seed the demo catalog.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

runDemoSeed(prisma)
  .then((result) => {
    console.log(
      `Demo catalog ready: ${result.categories} categories, brand ${
        result.brand ? "present" : "missing"
      }, ${result.products} products created, ${result.skipped} already existed.`,
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
