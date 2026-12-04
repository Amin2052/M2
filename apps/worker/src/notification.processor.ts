import { Worker } from "bullmq";
import {
  renderNotification,
  type NotificationChannel,
  type NotificationMessage,
} from "@bd/contracts";

import type { OutboxRepository } from "./outbox.repository.js";
import type { MessageSender } from "./senders.js";
import type { RedisConnection } from "./config.js";

export const NOTIFICATION_QUEUE = "notifications";

export interface NotificationJob {
  outboxId: string;
  topic: string;
  payload: NotificationMessage;
}

export interface NotificationProcessorOptions {
  connection: RedisConnection;
  outbox: OutboxRepository;
  senders: Record<NotificationChannel, MessageSender>;
  concurrency: number;
}

/**
 * BullMQ processor for one queued event.
 *
 * The job itself is not retried by the queue: on failure the outbox row is
 * rescheduled by `markFailed` and picked up again by the relay, so retry state
 * exists in exactly one place (the ledger) and survives a queue flush.
 */
export function createNotificationWorker(
  options: NotificationProcessorOptions,
): Worker<NotificationJob> {
  const worker = new Worker<NotificationJob>(
    NOTIFICATION_QUEUE,
    async (job) => {
      const { outboxId, payload } = job.data;

      try {
        const rendered = renderNotification(payload);
        const sender = options.senders[payload.channel];
        if (!sender) throw new Error(`No sender configured for ${payload.channel}`);

        await sender.send({
          channel: payload.channel,
          recipient: payload.recipient,
          subject: rendered.subject,
          body: rendered.body,
        });

        await options.outbox.markProcessed(outboxId);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await options.outbox.markFailed(outboxId, message);
        throw error;
      }
    },
    {
      connection: options.connection,
      concurrency: options.concurrency,
    },
  );

  worker.on("failed", (job, error) => {
    console.error(
      JSON.stringify({
        level: "error",
        service: "worker",
        message: "notification delivery failed",
        outboxId: job?.data.outboxId,
        error: error.message,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  return worker;
}
