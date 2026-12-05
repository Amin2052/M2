/**
 * Catalog rules that do not need a database.
 *
 * Kept separate from the services so they can be tested exhaustively without
 * PostgreSQL (which this environment does not have, `BLOCKERS.md` B-2) and so
 * one implementation of "when may this be published" exists for both the API
 * and any future import tool.
 */

import type { CatalogStatus, Locale } from "@bd/contracts";
import { resolveTranslation } from "@bd/contracts";

/** Fields a category tree node needs; anything else is carried through as-is. */
export interface TreeNode {
  id: string;
  parentId: string | null;
  sortOrder: number;
  translations: readonly { locale: Locale; name: string; slug: string }[];
}

/**
 * A URL-safe slug from English or Bangla text.
 *
 * Bangla letters are kept in Bangla: transliterating them would produce a slug
 * that is neither English nor Bangla, and percent-encoded UTF-8 works in every
 * browser. Combining marks (`\p{M}`) are preserved because a Bangla vowel sign
 * is a separate code point — without them `পুরুষ` would become `প-র-ষ`.
 */
export function slugify(value: string, maxLength = 180): string {
  const normalized = value.normalize("NFC").trim().toLowerCase();
  const slug = normalized
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");

  const truncated = slug.slice(0, maxLength).replace(/-+$/g, "");
  return truncated.length > 0 ? truncated : "item";
}

/**
 * `base`, or `base-2`, `base-3` … — whichever is free. `taken` holds the slugs
 * already used in the same locale; the unique index is the final authority, so a
 * caller that loses a race retries with the current set.
 */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let suffix = 2; suffix < 10_000; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error(`Cannot find a free slug for ${base}`);
}

const TRANSITIONS: Record<CatalogStatus, readonly CatalogStatus[]> = {
  DRAFT: ["IN_REVIEW", "ARCHIVED"],
  IN_REVIEW: ["PUBLISHED", "DRAFT"],
  PUBLISHED: ["DRAFT", "ARCHIVED"],
  ARCHIVED: ["DRAFT"],
};

/** Whether `from -> to` is a legal publishing step. Same-state is not a step. */
export function canTransition(from: CatalogStatus, to: CatalogStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedTransitions(from: CatalogStatus): readonly CatalogStatus[] {
  return TRANSITIONS[from];
}

export interface PublishableVariant {
  status: "ACTIVE" | "INACTIVE";
  pricePoisha: number;
  compareAtPricePoisha: number | null;
  sku: string;
}

export interface PublishableProduct {
  translations: readonly { locale: Locale; name: string; slug: string }[];
  variants: readonly PublishableVariant[];
}

/**
 * Everything that must be true before a product can go live. Returned as a list
 * of human-readable reasons rather than a boolean so the admin sees every
 * problem at once instead of fixing them one round trip at a time.
 */
export function publishBlockers(product: PublishableProduct): string[] {
  const blockers: string[] = [];

  const active = product.variants.filter((variant) => variant.status === "ACTIVE");
  if (product.translations.length === 0) {
    blockers.push("Add an English name before publishing.");
  }
  if (active.length === 0) {
    blockers.push("At least one active variant is required.");
  }
  for (const variant of active) {
    if (!Number.isInteger(variant.pricePoisha) || variant.pricePoisha <= 0) {
      blockers.push(`${variant.sku}: price must be a positive amount in poisha.`);
    }
    if (
      variant.compareAtPricePoisha !== null &&
      variant.compareAtPricePoisha <= variant.pricePoisha
    ) {
      blockers.push(`${variant.sku}: the compare-at price must be higher than the price.`);
    }
  }
  for (const translation of product.translations) {
    if (translation.slug.trim() === "") {
      blockers.push(`The ${translation.locale} translation needs a slug.`);
    }
  }

  return blockers;
}

/** `color:red` -> `{ optionCode: "color", valueCode: "red" }`. */
export function parseOptionKey(key: string): { optionCode: string; valueCode: string } | null {
  const separator = key.indexOf(":");
  if (separator <= 0 || separator === key.length - 1) return null;
  return { optionCode: key.slice(0, separator), valueCode: key.slice(separator + 1) };
}

/**
 * Checks that every `optionKey` on a variant points at an option value declared
 * on the same product. Without this a typo would create a variant nobody can
 * select, or silently drop the choice.
 */
export function unknownOptionKeys(
  options: readonly { code: string; values: readonly { code: string }[] }[],
  variants: readonly { sku: string; optionKeys: readonly string[] }[],
): string[] {
  const known = new Set<string>();
  for (const option of options) {
    for (const value of option.values) known.add(`${option.code}:${value.code}`);
  }

  const problems: string[] = [];
  for (const variant of variants) {
    for (const key of variant.optionKeys) {
      if (!known.has(key)) problems.push(`${variant.sku}: unknown option ${key}`);
    }
    const seen = new Set<string>();
    for (const key of variant.optionKeys) {
      const optionCode = parseOptionKey(key)?.optionCode ?? key;
      if (seen.has(optionCode)) problems.push(`${variant.sku}: two values for ${optionCode}`);
      seen.add(optionCode);
    }
  }
  return problems;
}

export interface ResolvedNode<T extends TreeNode> {
  node: T;
  slug: string;
  name: string;
  children: ResolvedNode<T>[];
}

/**
 * Builds the published category tree for one locale.
 *
 * A node whose parent is not in the input (archived, draft, deleted) is promoted
 * to the root instead of disappearing with its whole subtree: hiding a category
 * must not make its products unreachable.
 */
export function buildCategoryTree<T extends TreeNode>(
  nodes: readonly T[],
  locale: Locale,
): ResolvedNode<T>[] {
  const byId = new Map<string, ResolvedNode<T>>();
  for (const node of nodes) {
    const translation = resolveTranslation(node.translations, locale);
    if (!translation) continue;
    byId.set(node.id, {
      node,
      slug: translation.slug,
      name: translation.name,
      children: [],
    });
  }

  const roots: ResolvedNode<T>[] = [];
  for (const entry of byId.values()) {
    const parentId = entry.node.parentId;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent) parent.children.push(entry);
    else roots.push(entry);
  }

  const sort = (list: ResolvedNode<T>[]): void => {
    list.sort((a, b) => a.node.sortOrder - b.node.sortOrder || a.name.localeCompare(b.name));
    for (const entry of list) sort(entry.children);
  };
  sort(roots);

  return roots;
}

export interface ExistingVariantStock {
  sku: string;
  onHand: number;
  reserved: number;
}

export interface VariantReconciliationPlan {
  create: string[];
  update: string[];
  remove: string[];
  /** Variants the editor removed while they still hold stock. */
  blocked: string[];
}

/**
 * Compares the variants on the form with the rows already stored.
 *
 * Variants are matched by SKU, not by position, so editing a price keeps the
 * row — and therefore its stock level and movement history — instead of deleting
 * and recreating it. A variant that still holds stock cannot be dropped: the
 * editor is told to zero it first rather than the stock silently disappearing.
 */
export function planVariantReconciliation(
  existing: readonly ExistingVariantStock[],
  incomingSkus: readonly string[],
): VariantReconciliationPlan {
  const normalise = (sku: string): string => sku.trim().toUpperCase();
  const incoming = new Set(incomingSkus.map(normalise));
  const current = new Set(existing.map((variant) => normalise(variant.sku)));

  const plan: VariantReconciliationPlan = { create: [], update: [], remove: [], blocked: [] };
  for (const sku of incoming) {
    if (current.has(sku)) plan.update.push(sku);
    else plan.create.push(sku);
  }
  for (const variant of existing) {
    if (incoming.has(normalise(variant.sku))) continue;
    if (variant.onHand > 0 || variant.reserved > 0) plan.blocked.push(variant.sku);
    else plan.remove.push(variant.sku);
  }
  return plan;
}
