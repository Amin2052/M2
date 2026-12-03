import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service.js";
import { NOTIFICATION_TOPIC, type NotificationMessage } from "./notifications.types.js";

/**
 * The API never talks to an SMS or email provider directly. It writes an outbox
 * row, and the worker (a separate process) owns delivery, retries and dead
 * letters — so a provider outage cannot fail a sign-in or hold a transaction open.
 */
@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async queue(message: NotificationMessage): Promise<void> {
    const payload = {
      channel: message.channel,
      recipient: message.recipient,
      template: message.template,
      locale: message.locale,
      data: Object.fromEntries(Object.entries(message.data)),
    };

    await this.prisma.outboxEvent.create({
      data: { topic: NOTIFICATION_TOPIC, payload },
    });
  }

  async queueAll(messages: readonly NotificationMessage[]): Promise<void> {
    for (const message of messages) {
      await this.queue(message);
    }
  }
}
