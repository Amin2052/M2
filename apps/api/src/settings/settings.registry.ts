import { z } from "zod";

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");

/**
 * Typed settings. Every key is declared here with a schema and a default, so a
 * value read from the database can never arrive as the wrong type and the admin
 * UI has a single source of truth for the shape of each field.
 *
 * Keys are added by the phase that needs them; the defaults below are the
 * Phase 2 set (storefront, orders, inventory, security, notifications).
 */
export const SETTING_DEFINITIONS = {
  "store.name": z.string().trim().min(1).max(120).default("BD Commerce"),
  "store.legal_name": z.string().trim().max(200).default(""),
  "store.support_email": z.string().trim().max(254).default(""),
  "store.support_phone": z.string().trim().max(24).default(""),
  "store.default_locale": z.enum(["en", "bn"]).default("en"),
  "store.timezone": z.string().trim().max(64).default("Asia/Dhaka"),

  "orders.cod_enabled": z.boolean().default(true),
  "orders.cod_max_bdt": z.number().int().min(0).max(1_000_000).default(5_000),
  "orders.reservation_minutes": z.number().int().min(5).max(120).default(30),

  "inventory.low_stock_threshold": z.number().int().min(0).max(10_000).default(5),

  "security.staff_session_minutes": z.number().int().min(15).max(10_080).default(720),

  /** Hard ceiling on OTP SMS in one day, mirrored by OTP_DAILY_CAP in the API. */
  "notifications.sms_daily_cap": z.number().int().min(0).max(100_000).default(500),
  "notifications.quiet_hours": z
    .object({ start: timeOfDay, end: timeOfDay })
    .default({ start: "21:00", end: "09:00" }),
} as const;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;
export type SettingsShape = { [K in SettingKey]: z.infer<(typeof SETTING_DEFINITIONS)[K]> };
export type SettingsPatch = Partial<SettingsShape>;

export const SETTING_KEYS = Object.keys(SETTING_DEFINITIONS) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_DEFINITIONS, key);
}

export function defaultSettings(): SettingsShape {
  const result = {} as Record<SettingKey, unknown>;
  for (const key of SETTING_KEYS) {
    // `.default()` means parsing `undefined` yields the documented default.
    result[key] = SETTING_DEFINITIONS[key].parse(undefined);
  }
  return result as SettingsShape;
}

export function parseSettingValue<K extends SettingKey>(
  key: K,
  value: unknown,
): SettingsShape[K] {
  return SETTING_DEFINITIONS[key].parse(value) as SettingsShape[K];
}
