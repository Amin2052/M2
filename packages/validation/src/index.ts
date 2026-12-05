import { z } from "zod";

/** Shared input validation. Server-side validation is authoritative (workplan section 7). */

export const bdLocalMobilePattern = /^01[3-9]\d{8}$/;
export const bdE164MobilePattern = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes a Bangladesh mobile number to E.164 (`+8801XXXXXXXXX`).
 * Accepts local `01XXXXXXXXX`, `8801XXXXXXXXX` and already-normalized input.
 * Returns `null` when the number cannot be a Bangladesh mobile number.
 */
export function normalizeBangladeshPhone(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, "");
  if (bdLocalMobilePattern.test(compact)) {
    return `+880${compact.slice(1)}`;
  }
  if (bdE164MobilePattern.test(compact)) {
    return compact;
  }
  if (/^8801[3-9]\d{8}$/.test(compact)) {
    return `+${compact}`;
  }
  return null;
}

export const bdPhoneSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .max(20, "Phone number is too long")
  .transform((value) => normalizeBangladeshPhone(value))
  .refine((value): value is string => value !== null, {
    message: "Enter a valid Bangladesh mobile number, for example 01712345678",
  });

export const localeSchema = z.enum(["en", "bn"]);
export type SupportedLocale = z.infer<typeof localeSchema>;

export const quantitySchema = z.number().int().min(1).max(99);

/** Money is always an integer amount of minor units (poisha) on the wire. */
export const moneyMinorUnitsSchema = z.number().int().min(0);

export const cursorPaginationSchema = z.object({
  cursor: z.string().trim().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CursorPagination = z.infer<typeof cursorPaginationSchema>;

export const orderNumberSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9-]{8,32}$/, "Invalid order number");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");

/**
 * Staff sign-in input. The password rule is deliberately absent: rejecting a
 * short password at login would tell an attacker which guesses are close.
 */
export const staffLoginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your employee ID or email").max(254),
  password: z.string().min(1, "Enter your password").max(256),
});
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

/**
 * The opaque challenge token issued after the password step. It is checked by
 * length and shape only; the server decides whether it is still valid.
 */
export const twoFactorChallengeTokenSchema = z
  .string()
  .trim()
  .min(20, "Invalid verification step")
  .max(200, "Invalid verification step");

/** A six-digit authenticator code or a formatted recovery code. */
export const twoFactorCodeSchema = z
  .string()
  .trim()
  .min(6, "Enter the 6-digit code")
  .max(32, "Enter the 6-digit code");

export const twoFactorStartSchema = z.object({
  challengeToken: twoFactorChallengeTokenSchema,
});

export const twoFactorVerifySchema = z.object({
  challengeToken: twoFactorChallengeTokenSchema,
  code: twoFactorCodeSchema,
});
export type TwoFactorVerifyInput = z.infer<typeof twoFactorVerifySchema>;

export const twoFactorDisableSchema = z.object({
  password: z.string().min(1, "Enter your password").max(256),
  code: twoFactorCodeSchema,
});

/** Applied when a staff password is created or reset. */
export const staffPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(256, "Use at most 256 characters");

/** Cursor-paginated audit trail query. */
export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().trim().max(200).optional(),
  action: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(60).optional(),
  entityId: z.string().trim().max(120).optional(),
  actorId: z.string().uuid().optional(),
});
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;

/**
 * Password reset request. The identifier is only shape-checked: the endpoint
 * answers identically whether or not the account exists.
 */
export const passwordResetRequestSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your employee ID or email").max(254),
});
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;

export const passwordResetConfirmSchema = z.object({
  token: z.string().trim().min(20, "This reset link is not valid").max(200),
  password: staffPasswordSchema,
});
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;

// --- Catalog (Phase 3) -------------------------------------------------------

/** Latin and Bangla letters, digits and single hyphens. Bangla slugs stay in Bangla. */
export const slugPattern = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u;

export const productCodePattern = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

export const catalogTranslationSchema = z.object({
  locale: localeSchema,
  name: z.string().trim().min(2, "Enter at least 2 characters").max(200),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(slugPattern, "Use letters, digits and hyphens only")
    .optional(),
  description: z.string().trim().max(20000).optional(),
  metaTitle: z.string().trim().max(70).optional(),
  metaDescription: z.string().trim().max(200).optional(),
});
export type CatalogTranslationInput = z.infer<typeof catalogTranslationSchema>;

export const categoryInputSchema = z.object({
  parentId: z.string().uuid().nullish(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  translations: z.array(catalogTranslationSchema).min(1).max(2),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const brandInputSchema = z.object({
  logoKey: z.string().trim().max(300).nullish(),
  websiteUrl: z.string().trim().url().max(300).nullish(),
  translations: z.array(catalogTranslationSchema).min(1).max(2),
});
export type BrandInput = z.infer<typeof brandInputSchema>;

/** `color:red` — an option code plus a value code, used to build variant labels. */
export const variantOptionKeyPattern = /^[a-z0-9][a-z0-9-]{0,31}:[a-z0-9][a-z0-9-]{0,31}$/;

export const productOptionValueInputSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, "Use lowercase letters, digits and hyphens"),
  translations: z
    .array(z.object({ locale: localeSchema, name: z.string().trim().min(1).max(80) }))
    .min(1)
    .max(2),
});

export const productOptionInputSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, "Use lowercase letters, digits and hyphens"),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  translations: z
    .array(z.object({ locale: localeSchema, name: z.string().trim().min(1).max(80) }))
    .min(1)
    .max(2),
  values: z.array(productOptionValueInputSchema).min(1).max(50),
});
export type ProductOptionInput = z.infer<typeof productOptionInputSchema>;

export const productVariantInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{2,47}$/, "Use 3–48 letters, digits or hyphens"),
  pricePoisha: z.coerce.number().int().min(1, "Price must be at least ৳0.01").max(10_000_000_00),
  compareAtPricePoisha: z.coerce.number().int().min(1).max(10_000_000_00).nullish(),
  weightGrams: z.coerce.number().int().min(1).max(200_000).nullish(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  optionKeys: z.array(z.string().regex(variantOptionKeyPattern)).max(10).default([]),
});
export type ProductVariantInput = z.infer<typeof productVariantInputSchema>;

export const productCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(productCodePattern, "Use 3–32 letters, digits or hyphens"),
    brandId: z.string().uuid().nullish(),
    categoryIds: z.array(z.string().uuid()).min(1, "Choose at least one category").max(10),
    primaryCategoryId: z.string().uuid(),
    translations: z.array(catalogTranslationSchema).min(1).max(2),
    options: z.array(productOptionInputSchema).max(10).default([]),
    variants: z.array(productVariantInputSchema).min(1, "Add at least one variant").max(50),
  })
  .refine((value) => value.categoryIds.includes(value.primaryCategoryId), {
    message: "The primary category must be one of the selected categories",
    path: ["primaryCategoryId"],
  });
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productUpdateSchema = z
  .object({
    brandId: z.string().uuid().nullish(),
    categoryIds: z.array(z.string().uuid()).min(1).max(10).optional(),
    primaryCategoryId: z.string().uuid().optional(),
    translations: z.array(catalogTranslationSchema).min(1).max(2).optional(),
    options: z.array(productOptionInputSchema).max(10).optional(),
    variants: z.array(productVariantInputSchema).min(1).max(50).optional(),
  })
  .refine((value) => (value.options === undefined) === (value.variants === undefined), {
    message: "Options and variants are replaced together, because variants point at option values",
    path: ["variants"],
  });
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export const catalogStatusSchema = z.object({
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]),
  note: z.string().trim().max(500).optional(),
});
export type CatalogStatusInput = z.infer<typeof catalogStatusSchema>;

export const catalogListQuerySchema = z.object({
  locale: localeSchema.default("en"),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  cursor: z.string().trim().max(300).optional(),
  category: z.string().trim().max(200).optional(),
  brand: z.string().trim().max(200).optional(),
  q: z.string().trim().max(120).optional(),
  minPricePoisha: z.coerce.number().int().min(0).optional(),
  maxPricePoisha: z.coerce.number().int().min(0).optional(),
});
export type CatalogListQuery = z.infer<typeof catalogListQuerySchema>;

export const adminCatalogListQuerySchema = catalogListQuerySchema.extend({
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]).optional(),
});
export type AdminCatalogListQuery = z.infer<typeof adminCatalogListQuerySchema>;

export const productMediaInputSchema = z.object({
  storageKey: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .regex(/^[\w./-]+$/, "Use a plain object key"),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
  altEn: z.string().trim().max(300).optional(),
  altBn: z.string().trim().max(300).optional(),
  position: z.coerce.number().int().min(0).max(999).default(0),
});
export type ProductMediaInput = z.infer<typeof productMediaInputSchema>;

export * from "./admin-product.js";
export * from "./approvals.js";
export * from "./inventory.js";
export * from "./restock.js";
