/**
 * Notification vocabulary and copy, shared by the API (which queues a message),
 * the worker (which sends it) and, later, the admin preview. Keeping the copy in
 * one place is what stops an SMS and the screen that explains it from drifting.
 */

export const NOTIFICATION_CHANNELS = ["SMS", "EMAIL"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_TEMPLATES = {
  otpCode: "otp_code",
  staffPasswordReset: "staff_password_reset",
  staffPasswordChanged: "staff_password_changed",
  restockAvailable: "restock_available",
} as const;

export type NotificationTemplate =
  (typeof NOTIFICATION_TEMPLATES)[keyof typeof NOTIFICATION_TEMPLATES];

export interface NotificationMessage {
  channel: NotificationChannel;
  /** E.164 phone for SMS, address for email. */
  recipient: string;
  template: NotificationTemplate;
  locale: "en" | "bn";
  data: Record<string, string>;
}

export interface RenderedNotification {
  subject: string | null;
  body: string;
}

/** Length of one SMS segment in the GSM-7 alphabet, for cost estimates. */
export const SMS_SEGMENT_LENGTH = 160;

type Renderer = (
  channel: NotificationChannel,
  data: Record<string, string>,
) => RenderedNotification;

/**
 * English only for now. Bangla customer-facing copy arrives with the content
 * phase (workplan section 6), where it can be written and reviewed properly
 * rather than invented here.
 */
const RENDERERS: Record<NotificationTemplate, Renderer> = {
  otp_code: (channel, data) => {
    const code = data.code ?? "";
    const minutes = data.minutes ?? "5";
    return channel === "SMS"
      ? {
          subject: null,
          body: `BD Commerce: your verification code is ${code}. Expires in ${minutes} minutes. Never share it.`,
        }
      : {
          subject: "Your BD Commerce verification code",
          body: `Your verification code is ${code}. It expires in ${minutes} minutes. If you did not request it, ignore this message.`,
        };
  },

  staff_password_reset: (channel, data) => {
    const url = data.resetUrl ?? "";
    const minutes = data.minutes ?? "30";
    return channel === "SMS"
      ? {
          subject: null,
          body: `BD Commerce admin: reset your password within ${minutes} minutes: ${url}`,
        }
      : {
          subject: "Reset your BD Commerce admin password",
          body: [
            `A password reset was requested for ${data.employeeCode ?? "your account"}.`,
            "",
            `Open this link within ${minutes} minutes to choose a new password:`,
            url,
            "",
            "If you did not request it, tell a Super Admin immediately.",
          ].join("\n"),
        };
  },

  staff_password_changed: (channel, data) => ({
    subject: channel === "EMAIL" ? "Your BD Commerce admin password changed" : null,
    body: `The password for ${data.employeeCode ?? "your account"} was changed at ${
      data.changedAt ?? "just now"
    }. If this was not you, contact a Super Admin immediately.`,
  }),

  // Sent only to people who asked to be told about this one variant. No price is
  // included: a price can change between the request and the restock, and the
  // product page is the only place that is always current.
  restock_available: (channel, data) =>
    channel === "EMAIL"
      ? {
          subject: `${data.productName ?? "A product"} is back in stock`,
          body: [
            `Good news — ${data.productName ?? "a product"} (${
              data.sku ?? ""
            }) is back in stock at BD Commerce.`,
            "",
            "Stock may be limited, so please order soon. You are receiving this because you asked to be told when this item returned.",
          ].join("\n"),
        }
      : {
          subject: null,
          body: `BD Commerce: ${data.productName ?? "an item"} (${
            data.sku ?? ""
          }) is back in stock. Order soon while it lasts.`,
        },
};

export function renderNotification(
  message: Pick<NotificationMessage, "channel" | "template" | "data">,
): RenderedNotification {
  const renderer = RENDERERS[message.template];
  if (!renderer) throw new Error(`Unknown notification template: ${message.template}`);
  return renderer(message.channel, message.data);
}

/** Rounds up to whole SMS segments: an SMS is billed per segment. */
export function smsSegments(body: string): number {
  return Math.max(1, Math.ceil(body.length / SMS_SEGMENT_LENGTH));
}
