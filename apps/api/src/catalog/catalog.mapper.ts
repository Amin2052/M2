import type {
  BrandSummary,
  CatalogStatus,
  Locale,
  MediaAsset,
  ProductCategoryRef,
  ProductDetail,
  ProductOptionDto,
  ProductSummary,
  ProductVariantDto,
} from "@bd/contracts";
import { resolveTranslation } from "@bd/contracts";

/**
 * Row -> transport mapping shared by the public and admin services. The row
 * types are structural, so the Prisma results are accepted without importing
 * the generated client into anything that is not a service.
 */

export interface TranslationRow {
  locale: Locale;
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
}

export interface MediaRow {
  id: string;
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  altEn: string | null;
  altBn: string | null;
  position: number;
}

export interface VariantRow {
  id: string;
  sku: string;
  pricePoisha: number;
  compareAtPricePoisha: number | null;
  weightGrams: number | null;
  status: string;
  position: number;
  /** Loaded by the detail query only. */
  optionValues?: readonly { optionValueId: string }[];
}

export interface OptionRow {
  id: string;
  code: string;
  sortOrder: number;
  translations: readonly { locale: string; name: string }[];
  values: readonly {
    id: string;
    code: string;
    sortOrder: number;
    translations: readonly { locale: string; name: string }[];
  }[];
}

export interface BrandRow {
  id: string;
  logoKey: string | null;
  websiteUrl: string | null;
  translations: readonly { locale: string; name: string; slug: string }[];
}

export interface ProductRow {
  id: string;
  code: string;
  status: string;
  updatedAt: Date;
  translations: readonly TranslationRow[];
  brand: BrandRow | null;
  variants: readonly VariantRow[];
  media: readonly MediaRow[];
  options?: readonly OptionRow[];
  categories?: readonly {
    isPrimary: boolean;
    category: { translations: readonly { locale: string; name: string; slug: string }[] };
  }[];
  /** Present on the detail query; the list query does not load it. */
  description?: unknown;
}

export function mediaUrl(storageKey: string, base: string | null): string | null {
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/${storageKey.replace(/^\/+/, "")}`;
}

export function toMediaAsset(row: MediaRow, locale: Locale, base: string | null): MediaAsset {
  const alt = locale === "bn" ? (row.altBn ?? row.altEn ?? "") : (row.altEn ?? row.altBn ?? "");
  return {
    id: row.id,
    storageKey: row.storageKey,
    url: mediaUrl(row.storageKey, base),
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    alt,
    position: row.position,
  };
}

export function toBrandSummary(
  row: BrandRow,
  locale: Locale,
  mediaBase: string | null,
): BrandSummary | null {
  const translation =
    resolveTranslation(row.translations, locale) ?? theFirstTranslation(row.translations);
  if (!translation) return null;
  return {
    id: row.id,
    name: translation.name,
    slug: translation.slug,
    logoUrl: row.logoKey ? mediaUrl(row.logoKey, mediaBase) : null,
    websiteUrl: row.websiteUrl,
  };
}

/** Brands have no per-locale fallback beyond their rows; the first is the default. */
function theFirstTranslation(
  rows: readonly { locale: string; name: string; slug: string }[],
): { locale: string; name: string; slug: string } | null {
  return rows.find((row) => row.locale === "en") ?? rows[0] ?? null;
}

export function toPrimaryCategory(row: ProductRow, locale: Locale): ProductCategoryRef | null {
  const linked = row.categories?.find((entry) => entry.isPrimary) ?? row.categories?.[0];
  const translation = linked
    ? (resolveTranslation(linked.category.translations, locale) ??
      theFirstTranslation(linked.category.translations))
    : null;
  return translation ? { slug: translation.slug, name: translation.name } : null;
}

export function toProductSummary(
  row: ProductRow,
  locale: Locale,
  mediaBase: string | null,
): ProductSummary {
  const translation = resolveTranslation(row.translations, locale);
  const active = row.variants.filter((variant) => variant.status === "ACTIVE");
  const cheapest = [...active].sort((a, b) => a.pricePoisha - b.pricePoisha)[0];
  const image = row.media[0] ? toMediaAsset(row.media[0], locale, mediaBase) : null;

  return {
    id: row.id,
    code: row.code,
    slug: translation?.slug ?? "",
    name: translation?.name ?? "",
    shortDescription: translation?.shortDescription ?? "",
    status: row.status as CatalogStatus,
    priceFromPoisha: cheapest?.pricePoisha ?? null,
    compareAtPricePoisha: cheapest?.compareAtPricePoisha ?? null,
    brand: row.brand ? toBrandSummary(row.brand, locale, mediaBase) : null,
    primaryCategory: toPrimaryCategory(row, locale),
    image,
  };
}

export function toProductDetail(
  row: ProductRow,
  locale: Locale,
  mediaBase: string | null,
): ProductDetail {
  const summary = toProductSummary(row, locale, mediaBase);
  const translation = resolveTranslation(row.translations, locale);

  const options: ProductOptionDto[] = (row.options ?? []).map((option) => {
    const name = resolveTranslation(option.translations, locale)?.name ?? option.code;
    return {
      id: option.id,
      code: option.code,
      name,
      values: [...option.values]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((value) => ({
          id: value.id,
          code: value.code,
          name: resolveTranslation(value.translations, locale)?.name ?? value.code,
        })),
    };
  });

  const variants: ProductVariantDto[] = [...row.variants]
    .sort((a, b) => a.position - b.position)
    .map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      pricePoisha: variant.pricePoisha,
      compareAtPricePoisha: variant.compareAtPricePoisha,
      weightGrams: variant.weightGrams,
      status: variant.status as ProductVariantDto["status"],
      optionValueIds: (variant.optionValues ?? []).map((entry) => entry.optionValueId),
    }));

  return {
    ...summary,
    description: translation?.description ?? "",
    metaTitle: translation?.metaTitle ?? null,
    metaDescription: translation?.metaDescription ?? null,
    variants,
    options,
    media: [...row.media]
      .sort((a, b) => a.position - b.position)
      .map((media) => toMediaAsset(media, locale, mediaBase)),
    updatedAt: row.updatedAt.toISOString(),
  };
}
