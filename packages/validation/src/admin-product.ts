import {
  productCodePattern,
  productVariantInputSchema,
  slugPattern,
  type ProductCreateInput,
} from "./index.js";

/**
 * The admin product form is one flat object, while the API takes nested
 * translations, options and variants. These pure helpers translate between the
 * two so the mapping is tested once instead of living inside a React component.
 *
 * Money is entered in taka by a human and sent as integer poisha.
 */

export interface AdminOptionValueDraft {
  code: string;
  nameEn: string;
  nameBn: string;
}

export interface AdminOptionDraft {
  code: string;
  nameEn: string;
  nameBn: string;
  values: AdminOptionValueDraft[];
}

export interface AdminVariantDraft {
  sku: string;
  /** Human input in taka, e.g. `1249.50`. Converted to poisha on submit. */
  priceTaka: string;
  compareAtTaka: string;
  weightGrams: string;
  status: "ACTIVE" | "INACTIVE";
  /** `color:navy` keys built from the option checkboxes. */
  optionKeys: string[];
}

export interface AdminProductFormState {
  code: string;
  brandId: string;
  categoryIds: string[];
  primaryCategoryId: string;
  nameEn: string;
  slugEn: string;
  descriptionEn: string;
  metaTitleEn: string;
  metaDescriptionEn: string;
  nameBn: string;
  slugBn: string;
  descriptionBn: string;
  metaTitleBn: string;
  metaDescriptionBn: string;
  options: AdminOptionDraft[];
  variants: AdminVariantDraft[];
}

export type BuildResult =
  { ok: true; payload: ProductCreateInput } | { ok: false; errors: Record<string, string[]> };

export const emptyProductFormState: AdminProductFormState = {
  code: "",
  brandId: "",
  categoryIds: [],
  primaryCategoryId: "",
  nameEn: "",
  slugEn: "",
  descriptionEn: "",
  metaTitleEn: "",
  metaDescriptionEn: "",
  nameBn: "",
  slugBn: "",
  descriptionBn: "",
  metaTitleBn: "",
  metaDescriptionBn: "",
  options: [],
  variants: [
    {
      sku: "",
      priceTaka: "",
      compareAtTaka: "",
      weightGrams: "",
      status: "ACTIVE",
      optionKeys: [],
    },
  ],
};

const OPTION_CODE = /^[a-z0-9][a-z0-9-]{0,31}$/;

/** `1249.5` -> `124950`. Returns `null` for anything that is not a price. */
export function toPoisha(taka: string): number | null {
  const trimmed = taka.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Math.round(Number(trimmed) * 100);
  return Number.isSafeInteger(value) ? value : null;
}

/** `124950` -> `1249.5`, without trailing zeros. */
export function toTakaInput(poisha: number | null | undefined): string {
  if (poisha === null || poisha === undefined) return "";
  const taka = poisha / 100;
  return Number.isInteger(taka) ? String(taka) : taka.toFixed(2).replace(/0+$/, "");
}

interface TranslationInput {
  locale: "en" | "bn";
  name: string;
  slug?: string;
  description?: string;
  metaTitle?: string;
  metaDescription?: string;
}

function buildTranslation(
  locale: "en" | "bn",
  name: string,
  slug: string,
  description: string,
  metaTitle: string,
  metaDescription: string,
): TranslationInput | null {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) return null;

  const trimmedSlug = slug.trim();
  return {
    locale,
    name: trimmedName,
    ...(trimmedSlug.length > 0 ? { slug: trimmedSlug } : {}),
    ...(description.trim().length > 0 ? { description: description.trim() } : {}),
    ...(metaTitle.trim().length > 0 ? { metaTitle: metaTitle.trim() } : {}),
    ...(metaDescription.trim().length > 0 ? { metaDescription: metaDescription.trim() } : {}),
  };
}

/**
 * Validates the draft and produces the exact body the catalog API expects.
 * Every problem is returned at once, keyed by the control the admin should fix.
 */
export function buildProductPayload(state: AdminProductFormState): BuildResult {
  const errors: Record<string, string[]> = {};
  const add = (field: string, message: string): void => {
    (errors[field] ??= []).push(message);
  };

  const code = state.code.trim().toUpperCase();
  if (!productCodePattern.test(code)) {
    add("code", "Use 3–32 letters, digits or hyphens, starting with a letter or digit.");
  }

  const translations: TranslationInput[] = [];
  const en = buildTranslation(
    "en",
    state.nameEn,
    state.slugEn,
    state.descriptionEn,
    state.metaTitleEn,
    state.metaDescriptionEn,
  );
  if (!en) add("nameEn", "An English name is required.");
  else translations.push(en);

  const bn = buildTranslation(
    "bn",
    state.nameBn,
    state.slugBn,
    state.descriptionBn,
    state.metaTitleBn,
    state.metaDescriptionBn,
  );
  if (bn) translations.push(bn);

  for (const [field, slug] of [
    ["slugEn", state.slugEn],
    ["slugBn", state.slugBn],
  ] as const) {
    if (slug.trim().length > 0 && !slugPattern.test(slug.trim())) {
      add(field, "Use letters, digits and hyphens only.");
    }
  }
  if (state.nameBn.trim().length > 0 && state.nameBn.trim().length < 2) {
    add("nameBn", "Enter at least 2 characters, or leave the Bangla name empty.");
  }

  const categoryIds = [...new Set(state.categoryIds)];
  if (categoryIds.length === 0) add("categoryIds", "Choose at least one category.");
  if (!categoryIds.includes(state.primaryCategoryId)) {
    add("primaryCategoryId", "Choose a primary category from the selected ones.");
  }

  const options = state.options
    .filter((option) => option.code.trim().length > 0 || option.nameEn.trim().length > 0)
    .map((option, index) => {
      const optionCode = option.code.trim().toLowerCase();
      if (!OPTION_CODE.test(optionCode)) {
        add(`option-${index}`, "Option codes use lowercase letters, digits and hyphens.");
      }
      if (option.nameEn.trim().length === 0) {
        add(`option-${index}`, "Give the option an English name.");
      }
      const values = option.values
        .filter((value) => value.code.trim().length > 0 || value.nameEn.trim().length > 0)
        .map((value) => {
          const valueCode = value.code.trim().toLowerCase();
          if (!OPTION_CODE.test(valueCode)) {
            add(`option-${index}`, "Value codes use lowercase letters, digits and hyphens.");
          }
          if (value.nameEn.trim().length === 0) {
            add(`option-${index}`, "Give each value an English name.");
          }
          return {
            code: valueCode,
            translations: [
              { locale: "en" as const, name: value.nameEn.trim() },
              ...(value.nameBn.trim().length > 0
                ? [{ locale: "bn" as const, name: value.nameBn.trim() }]
                : []),
            ],
          };
        });

      if (values.length === 0) add(`option-${index}`, "Add at least one value.");
      return {
        code: optionCode,
        sortOrder: index,
        translations: [
          { locale: "en" as const, name: option.nameEn.trim() },
          ...(option.nameBn.trim().length > 0
            ? [{ locale: "bn" as const, name: option.nameBn.trim() }]
            : []),
        ],
        values,
      };
    });

  const knownKeys = new Set<string>();
  for (const option of options) {
    for (const value of option.values) knownKeys.add(`${option.code}:${value.code}`);
  }

  const seenSkus = new Set<string>();
  const variants = state.variants.map((variant, index) => {
    const sku = variant.sku.trim().toUpperCase();
    const pricePoisha = toPoisha(variant.priceTaka);
    const compareAt = variant.compareAtTaka.trim();
    const compareAtPricePoisha = compareAt.length > 0 ? toPoisha(compareAt) : null;
    const weight = variant.weightGrams.trim();

    if (!productVariantInputSchema.shape.sku.safeParse(sku).success) {
      add(`variant-${index}`, "Use 3–48 letters, digits or hyphens for the SKU.");
    }
    if (seenSkus.has(sku)) add(`variant-${index}`, `The SKU ${sku} is used twice.`);
    seenSkus.add(sku);

    if (pricePoisha === null || pricePoisha <= 0) {
      add(`variant-${index}`, "Enter a price above zero, in taka.");
    }
    if (compareAt.length > 0 && compareAtPricePoisha === null) {
      add(`variant-${index}`, "The compare-at price must be a number, for example 1499.");
    }
    if (
      compareAtPricePoisha !== null &&
      pricePoisha !== null &&
      compareAtPricePoisha <= pricePoisha
    ) {
      add(`variant-${index}`, "The compare-at price must be higher than the price.");
    }
    if (weight.length > 0 && (!/^\d+$/.test(weight) || Number(weight) <= 0)) {
      add(`variant-${index}`, "Weight must be a whole number of grams.");
    }

    for (const key of variant.optionKeys) {
      if (!knownKeys.has(key)) add(`variant-${index}`, `The option ${key} does not exist.`);
    }

    return {
      sku,
      pricePoisha: pricePoisha ?? 0,
      compareAtPricePoisha,
      weightGrams: weight.length > 0 ? Number(weight) : null,
      status: variant.status,
      optionKeys: variant.optionKeys,
    };
  });

  if (variants.length === 0) add("variants", "Add at least one variant.");
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    payload: {
      code,
      brandId: state.brandId.trim().length > 0 ? state.brandId : null,
      categoryIds,
      primaryCategoryId: state.primaryCategoryId,
      translations: translations.map((translation) => ({
        locale: translation.locale,
        name: translation.name,
        ...(translation.slug ? { slug: translation.slug } : {}),
        ...(translation.description ? { description: translation.description } : {}),
        ...(translation.metaTitle ? { metaTitle: translation.metaTitle } : {}),
        ...(translation.metaDescription ? { metaDescription: translation.metaDescription } : {}),
      })),
      options,
      variants: variants.map((variant) => ({
        ...variant,
        // `productVariantInputSchema` defaults this, but the payload type wants it.
        compareAtPricePoisha: variant.compareAtPricePoisha ?? undefined,
        weightGrams: variant.weightGrams ?? undefined,
      })),
    },
  };
}

export interface EditableProduct {
  code: string;
  brandId: string | null;
  translations: {
    locale: string;
    name: string;
    slug: string;
    description: string;
    metaTitle: string | null;
    metaDescription: string | null;
  }[];
  categories: { categoryId: string; isPrimary: boolean }[];
  options: {
    code: string;
    translations: { locale: string; name: string }[];
    values: { code: string; translations: { locale: string; name: string }[] }[];
  }[];
  variants: {
    sku: string;
    pricePoisha: number;
    compareAtPricePoisha: number | null;
    weightGrams: number | null;
    status: "ACTIVE" | "INACTIVE";
    optionKeys: string[];
  }[];
}

/** Turns the API's editable product into the flat form state. */
export function productToFormState(product: EditableProduct): AdminProductFormState {
  const en = product.translations.find((entry) => entry.locale === "en");
  const bn = product.translations.find((entry) => entry.locale === "bn");
  const primary = product.categories.find((entry) => entry.isPrimary);

  return {
    code: product.code,
    brandId: product.brandId ?? "",
    categoryIds: product.categories.map((entry) => entry.categoryId),
    primaryCategoryId: primary?.categoryId ?? product.categories[0]?.categoryId ?? "",
    nameEn: en?.name ?? "",
    slugEn: en?.slug ?? "",
    descriptionEn: en?.description ?? "",
    metaTitleEn: en?.metaTitle ?? "",
    metaDescriptionEn: en?.metaDescription ?? "",
    nameBn: bn?.name ?? "",
    slugBn: bn?.slug ?? "",
    descriptionBn: bn?.description ?? "",
    metaTitleBn: bn?.metaTitle ?? "",
    metaDescriptionBn: bn?.metaDescription ?? "",
    options: product.options.map((option) => ({
      code: option.code,
      nameEn: option.translations.find((entry) => entry.locale === "en")?.name ?? "",
      nameBn: option.translations.find((entry) => entry.locale === "bn")?.name ?? "",
      values: option.values.map((value) => ({
        code: value.code,
        nameEn: value.translations.find((entry) => entry.locale === "en")?.name ?? "",
        nameBn: value.translations.find((entry) => entry.locale === "bn")?.name ?? "",
      })),
    })),
    variants: product.variants.map((variant) => ({
      sku: variant.sku,
      priceTaka: toTakaInput(variant.pricePoisha),
      compareAtTaka: toTakaInput(variant.compareAtPricePoisha),
      weightGrams: variant.weightGrams === null ? "" : String(variant.weightGrams),
      status: variant.status,
      optionKeys: variant.optionKeys.filter((key) => key.length > 0),
    })),
  };
}
