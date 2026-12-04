import type { BrandSummary, CategoryNode, ProductDetail, ProductSummary } from "@bd/contracts";

import { apiBaseUrl } from "./store-config";

export type CatalogResult<T> =
  { ok: true; data: T } | { ok: false; reason: "unavailable" | "not_found" };

const REQUEST_TIMEOUT_MS = 5_000;

/**
 * Server-side catalog read. Anonymous, `no-store`, bounded by a timeout so a
 * slow API renders the error state instead of hanging the page. A 404 is kept
 * separate from an outage: the first is a missing product, the second must not
 * be cached as one.
 */
async function getJson<T>(path: string): Promise<CatalogResult<T>> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (response.status === 404) return { ok: false, reason: "not_found" };
    if (!response.ok) return { ok: false, reason: "unavailable" };

    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function getCategories(locale: string): Promise<CatalogResult<{ items: CategoryNode[] }>> {
  return getJson(`/catalog/categories?locale=${encodeURIComponent(locale)}`);
}

export function getCategory(
  locale: string,
  slug: string,
): Promise<
  CatalogResult<{ category: CategoryNode; breadcrumb: { slug: string; name: string }[] }>
> {
  return getJson(
    `/catalog/categories/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`,
  );
}

export function getBrands(locale: string): Promise<CatalogResult<{ items: BrandSummary[] }>> {
  return getJson(`/catalog/brands?locale=${encodeURIComponent(locale)}`);
}

export function getProducts(
  locale: string,
  params: { category?: string; q?: string; cursor?: string; limit?: number } = {},
): Promise<CatalogResult<{ items: ProductSummary[]; nextCursor: string | null }>> {
  const search = new URLSearchParams({ locale });
  if (params.category) search.set("category", params.category);
  if (params.q) search.set("q", params.q);
  if (params.cursor) search.set("cursor", params.cursor);
  if (params.limit) search.set("limit", String(params.limit));
  return getJson(`/catalog/products?${search.toString()}`);
}

export function getProduct(locale: string, slug: string): Promise<CatalogResult<ProductDetail>> {
  return getJson(
    `/catalog/products/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`,
  );
}
