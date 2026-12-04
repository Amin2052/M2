/**
 * Locale and money formatting for the two supported locales (workplan section 6).
 *
 * Money is always an integer count of poisha (1 BDT = 100 poisha) everywhere in
 * the system; formatting happens only at the edge. Binary floating point never
 * touches a price.
 */

export const SUPPORTED_LOCALES = ["en", "bn"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  bn: "বাংলা",
};

export const CURRENCY_CODE = "BDT";
export const POISHA_PER_TAKA = 100;
export const STORE_TIMEZONE = "Asia/Dhaka";

const INTL_LOCALES: Record<Locale, string> = {
  en: "en-BD",
  bn: "bn-BD",
};

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"] as const;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** `128450` poisha -> `৳1,284.50` (Bangla digits in `bn`). */
export function formatBdt(
  poisha: number,
  locale: Locale = DEFAULT_LOCALE,
  options: { withSymbol?: boolean; maximumFractionDigits?: number } = {},
): string {
  if (!Number.isFinite(poisha)) return "—";
  const { withSymbol = true, maximumFractionDigits = 2 } = options;

  const formatted = new Intl.NumberFormat(INTL_LOCALES[locale], {
    style: withSymbol ? "currency" : "decimal",
    currency: CURRENCY_CODE,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(poisha / POISHA_PER_TAKA);

  return formatted;
}

/** Converts ASCII digits to Bangla digits; other characters pass through. */
export function toLocaleDigits(value: string, locale: Locale): string {
  if (locale !== "bn") return value;
  return value.replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)] ?? digit);
}

/** `2026-03-09T14:05:00Z` -> `9 Mar 2026, 8:05 pm` in Asia/Dhaka. */
export function formatDateTime(
  value: Date | string,
  locale: Locale = DEFAULT_LOCALE,
  timeZone: string = STORE_TIMEZONE,
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

/** `01712345678` -> `+8801712345678`; already-international input is kept. */
export function normalizeBdPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "").replace(/^\+/, "");

  if (digits.startsWith("880") && digits.length === 13) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+88${digits}`;
  if (digits.startsWith("1") && digits.length === 10) return `+880${digits}`;
  return null;
}

/** `+8801712345678` -> `01712-345678` for display to a Bangladeshi reader. */
export function formatBdPhone(e164: string, locale: Locale = DEFAULT_LOCALE): string {
  const local = e164.startsWith("+880") ? `0${e164.slice(4)}` : e164;
  // Bangladeshi mobile numbers are written 5 + 6 digits after the trunk zero.
  const grouped = /^0\d{4}\d{6}$/.test(local) ? `${local.slice(0, 5)}-${local.slice(5)}` : local;
  return toLocaleDigits(grouped, locale);
}

/** Minimal, dependency-free plural helper for the handful of counted nouns. */
export function pluralize(
  count: number,
  forms: { one: string; other: string },
  locale: Locale = DEFAULT_LOCALE,
): string {
  const digits = toLocaleDigits(String(count), locale);
  return `${digits} ${count === 1 ? forms.one : forms.other}`;
}
