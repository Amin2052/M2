import { Controller, Get, Param, Query } from "@nestjs/common";
import type { BrandSummary, CategoryNode, ProductDetail, ProductSummary } from "@bd/contracts";
import { resolveLocale, type Locale } from "@bd/contracts";
import { catalogListQuerySchema } from "@bd/validation";

import { parseInput } from "../common/validation.js";
import { Public } from "../identity/rbac/auth.decorators.js";
import { CatalogQueryService } from "./catalog.query.service.js";

/**
 * Anonymous storefront reads. Prices left the database as integer poisha and are
 * formatted by the client with `@bd/contracts`; nothing here accepts a price, a
 * status or a slug filter that could widen the query to unpublished rows.
 */
@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalog: CatalogQueryService) {}

  @Get("categories")
  @Public()
  async categories(@Query("locale") locale?: string): Promise<{ items: CategoryNode[] }> {
    return { items: await this.catalog.listCategories(resolveLocale(locale)) };
  }

  @Get("categories/:slug")
  @Public()
  async category(
    @Param("slug") slug: string,
    @Query("locale") locale?: string,
  ): Promise<{ category: CategoryNode; breadcrumb: { slug: string; name: string }[] }> {
    return this.catalog.getCategory(resolveLocale(locale), slug);
  }

  @Get("brands")
  @Public()
  async brands(@Query("locale") locale?: string): Promise<{ items: BrandSummary[] }> {
    return { items: await this.catalog.listBrands(resolveLocale(locale)) };
  }

  @Get("products")
  @Public()
  async products(
    @Query() query: unknown,
  ): Promise<{ items: ProductSummary[]; nextCursor: string | null }> {
    return this.catalog.listProducts(parseInput(catalogListQuerySchema, query));
  }

  @Get("products/:slug")
  @Public()
  async product(
    @Param("slug") slug: string,
    @Query("locale") localeParam?: string,
  ): Promise<ProductDetail> {
    const locale: Locale = resolveLocale(localeParam);
    return this.catalog.getProduct(locale, slug);
  }
}
