/**
 * Catalog transport contracts (workplan section 5, catalog/media).
 *
 * Prices are integer poisha (ADR-017). Customer-facing text is resolved to one
 * locale per request, with a defined fallback: a `bn` request falls back to `en`
 * rather than showing an empty field.
 */

import type { Locale } from "./locale.js";
import { DEFAULT_LOCALE } from "./locale.js";

export const CATALOG_STATUSES = ["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"] as const;
export type CatalogStatus = (typeof CATALOG_STATUSES)[number];

export const VARIANT_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type VariantStatus = (typeof VARIANT_STATUSES)[number];

/**
 * The order in which a translation is looked up. `bn` shows the English text
 * when Bangla has not been written yet, so a half-translated catalog never has
 * blank cards; English has no fallback of its own.
 */
export const LOCALE_FALLBACK: Record<Locale, readonly Locale[]> = {
  en: ["en"],
  bn: ["bn", "en"],
};

export interface CatalogTranslation {
  locale: Locale;
  name: string;
  slug: string;
}

export interface MediaAsset {
  id: string;
  /** Object key inside the media bucket. */
  storageKey: string;
  /** Absolute URL when a public media base is configured, otherwise `null`. */
  url: string | null;
  mimeType: string;
  width: number;
  height: number;
  /** Alt text in the requested locale, falling back as the rest of the copy does. */
  alt: string;
  position: number;
}

export interface BrandSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  websiteUrl: string | null;
}

/** One node of the published category tree. */
export interface CategoryNode {
  id: string;
  slug: string;
  name: string;
  description: string;
  metaTitle: string | null;
  metaDescription: string | null;
  sortOrder: number;
  children: CategoryNode[];
}

/** Category as the admin list needs it: every status, flat. */
export interface CategorySummary {
  id: string;
  slug: string;
  name: string;
  status: CatalogStatus;
  parentId: string | null;
  sortOrder: number;
  updatedAt: string;
}

export interface ProductCategoryRef {
  slug: string;
  name: string;
}

export interface ProductSummary {
  id: string;
  code: string;
  slug: string;
  name: string;
  shortDescription: string;
  status: CatalogStatus;
  /** Lowest active variant price, or `null` when the product has no active variant. */
  priceFromPoisha: number | null;
  compareAtPricePoisha: number | null;
  brand: BrandSummary | null;
  primaryCategory: ProductCategoryRef | null;
  image: MediaAsset | null;
}

export interface ProductOptionValueDto {
  id: string;
  code: string;
  name: string;
}

export interface ProductOptionDto {
  id: string;
  code: string;
  name: string;
  values: ProductOptionValueDto[];
}

export interface ProductVariantDto {
  id: string;
  sku: string;
  pricePoisha: number;
  compareAtPricePoisha: number | null;
  weightGrams: number | null;
  status: VariantStatus;
  optionValueIds: string[];
}

export interface ProductDetail extends ProductSummary {
  description: string;
  metaTitle: string | null;
  metaDescription: string | null;
  variants: ProductVariantDto[];
  options: ProductOptionDto[];
  media: MediaAsset[];
  updatedAt: string;
}

/** One entry of the admin product list; includes drafts and their status. */
export interface AdminProductRow extends Omit<ProductSummary, "image"> {
  brand: BrandSummary | null;
  updatedAt: string;
  variantCount: number;
}

export interface PublishNote {
  note?: string;
}

/**
 * Resolves the best translation for a locale. Returns `null` only when no row
 * exists in any fallback locale.
 */
export function resolveTranslation<T extends { locale: string }>(
  rows: readonly T[],
  locale: Locale,
): T | null {
  const chain = LOCALE_FALLBACK[locale] ?? [DEFAULT_LOCALE];
  for (const candidate of chain) {
    const match = rows.find((row) => row.locale === candidate);
    if (match) return match;
  }
  return rows[0] ?? null;
}
