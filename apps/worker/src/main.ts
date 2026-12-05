import { Queue, type Worker } from "bullmq";
import { Pool } from "pg";

import { loadEnv, parseRedisUrl } from "./config.js";
import { InventoryRepository, InventoryScheduler } from "./inventory.jobs.js";
import {
  NOTIFICATION_QUEUE,
  createNotificationWorker,
  type NotificationJob,
} from "./notification.processor.js";
import { OutboxRelay } from "./outbox.relay.js";
import { OutboxRepository } from "./outbox.repository.js";
import { WorkerRuntime } from "./runtime.js";
import { LogSender } from "./senders.js";

const env = loadEnv();
const runtime = new WorkerRuntime({ name: "bd-commerce-worker" });
runtime.start();

const pool = new Pool({ connectionString: env.DATABASE_URL, max: 5 });
const outbox = new OutboxRepository(pool, env.OUTBOX_MAX_ATTEMPTS);

// Reservation expiry and the stock reconciliation run whenever the database is
// reachable; they do not depend on Redis or the queue.
const inventoryRepository = new InventoryRepository(pool);
const inventoryScheduler = new InventoryScheduler({
  releaseExpired: () => inventoryRepository.releaseExpired(),
  reconcile: () => inventoryRepository.reconcile(),
  expiryIntervalMs: env.INVENTORY_EXPIRY_INTERVAL_MS,
  reconcileIntervalMs: env.INVENTORY_RECONCILE_INTERVAL_MS,
});
inventoryScheduler.start();

const allowLogTransport = env.NODE_ENV !== "production";
const senders = {
  SMS: new LogSender("SMS", allowLogTransport),
  EMAIL: new LogSender("EMAIL", allowLogTransport),
};

let queue: Queue<NotificationJob> | null = null;
let worker: Worker<NotificationJob> | null = null;
let relay: OutboxRelay | null = null;
let staleTimer: NodeJS.Timeout | null = null;

if (env.REDIS_URL) {
  const connection = parseRedisUrl(env.REDIS_URL);

  queue = new Queue<NotificationJob>(NOTIFICATION_QUEUE, { connection });
  worker = createNotificationWorker({
    connection,
    outbox,
    senders,
    concurrency: env.WORKER_CONCURRENCY,
  });
  relay = new OutboxRelay(outbox, queue, {
    batchSize: env.OUTBOX_BATCH_SIZE,
    pollMs: env.OUTBOX_POLL_MS,
  });
  relay.start();

  staleTimer = setInterval(() => {
    void outbox
      .requeueStale(env.OUTBOX_LOCK_TIMEOUT_SECONDS)
      .then((count) => {
        if (count > 0) {
          console.warn(
            JSON.stringify({
              level: "warn",
              service: "worker",
              message: "requeued stale outbox events",
              count,
              timestamp: new Date().toISOString(),
            }),
          );
        }
      })
      .catch((error: unknown) => {
        console.error(
          JSON.stringify({
            level: "error",
            service: "worker",
            message: "could not requeue stale outbox events",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      });
  }, 60_000);
  staleTimer.unref();
} else {
  console.warn(
    JSON.stringify({
      level: "warn",
      service: "worker",
      message: "REDIS_URL is not set: the outbox relay and queue processors are idle",
      timestamp: new Date().toISOString(),
    }),
  );
}

const shutdown = (signal: NodeJS.Signals): void => {
  void (async () => {
    if (staleTimer) clearInterval(staleTimer);
    await inventoryScheduler.stop();
    await relay?.stop();
    await worker?.close();
    await queue?.close();
    await pool.end();
    await runtime.stop(signal);
    process.exit(0);
  })();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
