import type { Queue } from "bullmq";

import type { OutboxRepository } from "./outbox.repository.js";
import { NOTIFICATION_QUEUE, type NotificationJob } from "./notification.processor.js";

export interface OutboxRelayOptions {
  batchSize: number;
  pollMs: number;
}

const NOTIFICATION_TOPIC = "notification.send";

/**
 * Moves due outbox rows into the queue.
 *
 * The relay is deliberately the only producer: an event is claimed, enqueued and
 * then acknowledged by the processor, so a crash between the API's write and the
 * send cannot lose the message. An unknown topic is marked failed rather than
 * dropped, so a wiring mistake shows up instead of disappearing.
 */
export class OutboxRelay {
  private timer: NodeJS.Timeout | null = null;
  private stopping = false;

  constructor(
    private readonly outbox: OutboxRepository,
    private readonly queue: Queue<NotificationJob>,
    private readonly options: OutboxRelayOptions,
  ) {}

  start(): void {
    if (this.timer) return;
    this.stopping = false;
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.stopping = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** One pass; exposed so tests and operators can drain the outbox on demand. */
  async tick(): Promise<number> {
    const events = await this.outbox.claim(this.options.batchSize);

    for (const event of events) {
      if (event.topic !== NOTIFICATION_TOPIC) {
        await this.outbox.markFailed(event.id, `No relay handler for topic "${event.topic}"`);
        continue;
      }

      await this.queue.add(
        NOTIFICATION_QUEUE,
        { outboxId: event.id, topic: event.topic, payload: event.payload } as NotificationJob,
        {
          jobId: `${event.id}:${event.attempts}`,
          removeOnComplete: { age: 3_600, count: 1_000 },
          removeOnFail: { age: 86_400, count: 5_000 },
        },
      );
    }

    return events.length;
  }

  private schedule(delayMs: number): void {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      void this.runOnce();
    }, delayMs);
    this.timer.unref?.();
  }

  private async runOnce(): Promise<void> {
    try {
      await this.tick();
    } catch (error) {
      console.error(
        JSON.stringify({
          level: "error",
          service: "worker",
          message: "outbox relay pass failed",
          error: error instanceof Error ? error.message : String(error),
          timestamp: new Date().toISOString(),
        }),
      );
    } finally {
      this.schedule(this.options.pollMs);
    }
  }
}
