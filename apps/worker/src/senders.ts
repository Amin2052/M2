import type { NotificationChannel } from "@bd/contracts";

export interface OutgoingMessage {
  channel: NotificationChannel;
  recipient: string;
  subject: string | null;
  body: string;
}

export interface MessageSender {
  send(message: OutgoingMessage): Promise<void>;
}

/**
 * Development sender: logs that a message was delivered without printing its
 * body, because the body carries one-time codes and reset links.
 *
 * In production it throws instead of pretending to deliver. A silent no-op would
 * mean an OTP that never arrives and a reset link that never works; a failing
 * outbox row is visible on the dashboard and in `last_error`. The real adapters
 * are added when the owner chooses an SMS and email provider (OWNER_ACTIONS).
 */
export class LogSender implements MessageSender {
  constructor(
    private readonly channel: NotificationChannel,
    private readonly allowInProduction: boolean,
  ) {}

  async send(message: OutgoingMessage): Promise<void> {
    if (!this.allowInProduction && process.env.NODE_ENV === "production") {
      throw new Error(`No ${this.channel} provider is configured`);
    }

    console.log(
      JSON.stringify({
        level: "info",
        service: "worker",
        message: "notification sent (log transport)",
        channel: message.channel,
        recipient: maskRecipient(message.recipient),
        subject: message.subject,
        bodyLength: message.body.length,
        timestamp: new Date().toISOString(),
      }),
    );
  }
}

/** `+8801712345678` -> `+880******5678`; `a@b.com` -> `a***@b.com`. */
export function maskRecipient(recipient: string): string {
  if (recipient.includes("@")) {
    const [local, domain] = recipient.split("@");
    return `${(local ?? "").slice(0, 1)}***@${domain ?? ""}`;
  }
  if (recipient.length <= 6) return "***";
  return `${recipient.slice(0, 4)}${"*".repeat(Math.max(0, recipient.length - 7))}${recipient.slice(-3)}`;
}
