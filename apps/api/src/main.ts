import "reflect-metadata";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

import { AppModule } from "./app.module.js";
import { correlationIdMiddleware } from "./common/correlation-id.middleware.js";
import { loadEnv } from "./config/env.js";

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  app.setGlobalPrefix(env.API_BASE_PATH.replace(/^\//, ""));
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.enableCors({
    origin: env.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  });
  app.use(correlationIdMiddleware);
  app.enableShutdownHooks();

  await app.listen(env.API_PORT, "0.0.0.0");

  const logger = new Logger("Bootstrap");
  logger.log(`API listening on port ${env.API_PORT} with prefix ${env.API_BASE_PATH}`);
}

bootstrap().catch((error: unknown) => {
  // Log configuration/startup failures plainly; never echo secrets.
  const message = error instanceof Error ? error.message : "Unknown startup failure";
  console.error(`API failed to start: ${message}`);
  process.exit(1);
});
