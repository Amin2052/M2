import { Inject, Injectable } from "@nestjs/common";
import type {
  BrandSummary,
  CategoryNode,
  Locale,
  ProductDetail,
  ProductSummary,
} from "@bd/contracts";
import { resolveTranslation } from "@bd/contracts";
import type { CatalogListQuery } from "@bd/validation";

import { ENV } from "../config/env.provider.js";
import type { AppEnv } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { buildCategoryTree, type ResolvedNode } from "./catalog.domain.js";
import { catalogNotFound } from "./catalog.errors.js";
import {
  toBrandSummary,
  toProductDetail,
  toProductSummary,
  type TranslationRow,
} from "./catalog.mapper.js";

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

interface CategoryRow {
  id: string;
  parentId: string | null;
  sortOrder: number;
  translations: TranslationRow[];
}

type TreeEntry = ResolvedNode<CategoryRow>;

function toCategoryNode(entry: TreeEntry, locale: Locale): CategoryNode {
  const translation = resolveTranslation(entry.node.translations, locale);
  return {
    id: entry.node.id,
    slug: entry.slug,
    name: entry.name,
    description: translation?.description ?? "",
    metaTitle: translation?.metaTitle ?? null,
    metaDescription: translation?.metaDescription ?? null,
    sortOrder: entry.node.sortOrder,
    children: entry.children.map((child) => toCategoryNode(child, locale)),
  };
}

/**
 * Read model for the storefront. Every query filters on `PUBLISHED` and
 * `deletedAt: null` in the database, so an unpublished draft can never leak
 * through a filter the caller forgot.
 */
@Injectable()
export class CatalogQueryService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  private get mediaBase(): string | null {
    return this.env.MEDIA_PUBLIC_BASE_URL ?? null;
  }

  async listCategories(locale: Locale): Promise<CategoryNode[]> {
    const rows = await this.prisma.category.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      include: { translations: true },
    });

    return buildCategoryTree(rows, locale).map((entry) => toCategoryNode(entry, locale));
  }

  async getCategory(
    locale: Locale,
    slug: string,
  ): Promise<{ category: CategoryNode; breadcrumb: { slug: string; name: string }[] }> {
    const rows = await this.prisma.category.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      include: { translations: true },
    });
    const tree = buildCategoryTree(rows, locale);

    const path: { slug: string; name: string }[] = [];
    const walk = (nodes: typeof tree): CategoryNode | null => {
      for (const node of nodes) {
        path.push({ slug: node.slug, name: node.name });
        if (node.slug === slug) return toCategoryNode(node, locale);
        const found = walk(node.children);
        if (found) return found;
        path.pop();
      }
      return null;
    };

    const category = walk(tree);
    if (!category) throw catalogNotFound("Category");
    return { category, breadcrumb: path };
  }

  async listBrands(locale: Locale): Promise<BrandSummary[]> {
    const rows = await this.prisma.brand.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      include: { translations: true },
      orderBy: { createdAt: "asc" },
    });
    return rows
      .map((row) => toBrandSummary(row, locale, this.mediaBase))
      .filter((brand): brand is BrandSummary => brand !== null);
  }

  async listProducts(query: CatalogListQuery): Promise<Page<ProductSummary>> {
    const cursor = query.cursor ? decodeProductCursor(query.cursor) : null;
    const priceRange =
      query.minPricePoisha !== undefined || query.maxPricePoisha !== undefined
        ? {
            ...(query.minPricePoisha !== undefined ? { gte: query.minPricePoisha } : {}),
            ...(query.maxPricePoisha !== undefined ? { lte: query.maxPricePoisha } : {}),
          }
        : null;

    const rows = await this.prisma.product.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        ...(query.q
          ? {
              translations: {
                some: { name: { contains: query.q, mode: "insensitive" as const } },
              },
            }
          : {}),
        ...(query.category
          ? {
              categories: {
                some: {
                  category: {
                    status: "PUBLISHED" as const,
                    deletedAt: null,
                    translations: { some: { slug: query.category } },
                  },
                },
              },
            }
          : {}),
        ...(query.brand
          ? {
              brand: {
                deletedAt: null,
                translations: { some: { slug: query.brand } },
              },
            }
          : {}),
        ...(priceRange
          ? { variants: { some: { status: "ACTIVE" as const, pricePoisha: priceRange } } }
          : {}),
        ...(cursor
          ? {
              OR: [
                { publishedAt: { lt: cursor.publishedAt } },
                { publishedAt: cursor.publishedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: {
        translations: true,
        brand: { include: { translations: true } },
        variants: { where: { status: "ACTIVE" }, orderBy: { pricePoisha: "asc" }, take: 1 },
        media: { orderBy: { position: "asc" }, take: 1 },
        categories: { include: { category: { include: { translations: true } } } },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      items: page.map((row) => toProductSummary(row, query.locale, this.mediaBase)),
      nextCursor:
        rows.length > query.limit && last?.publishedAt
          ? encodeProductCursor({ publishedAt: last.publishedAt, id: last.id })
          : null,
    };
  }

  async getProduct(locale: Locale, slug: string): Promise<ProductDetail> {
    const row = await this.prisma.product.findFirst({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        translations: { some: { locale, slug } },
      },
      include: {
        translations: true,
        brand: { include: { translations: true } },
        variants: { orderBy: { position: "asc" }, include: { optionValues: true } },
        media: { orderBy: { position: "asc" } },
        options: {
          orderBy: { sortOrder: "asc" },
          include: {
            translations: true,
            values: {
              orderBy: { sortOrder: "asc" },
              include: { translations: true },
            },
          },
        },
        categories: { include: { category: { include: { translations: true } } } },
      },
    });

    if (!row) throw catalogNotFound("Product");
    return toProductDetail(row, locale, this.mediaBase);
  }
}

export function encodeProductCursor(value: { publishedAt: Date; id: string }): string {
  return Buffer.from(`${value.publishedAt.toISOString()}|${value.id}`, "utf8").toString(
    "base64url",
  );
}

export function decodeProductCursor(cursor: string): { publishedAt: Date; id: string } | null {
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    if (!iso || !id) return null;
    const publishedAt = new Date(iso);
    if (Number.isNaN(publishedAt.getTime())) return null;
    return { publishedAt, id };
  } catch {
    return null;
  }
}
