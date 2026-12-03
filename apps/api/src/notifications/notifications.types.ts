export {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TEMPLATES,
  type NotificationChannel,
  type NotificationMessage,
  type NotificationTemplate,
} from "@bd/contracts";

/** Topic every notification row uses in `outbox_events`. */
export const NOTIFICATION_TOPIC = "notification.send";

export interface OutboxRow {
  id: string;
  topic: string;
  payload: unknown;
  attempts: number;
}

export const OUTBOX_MAX_ATTEMPTS = 8;

/** Exponential backoff in seconds: 30, 60, 120, 240, … capped at one hour. */
export function retryDelaySeconds(attempts: number): number {
  return Math.min(30 * 2 ** Math.max(0, attempts - 1), 3_600);
}
