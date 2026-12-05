import { Inject, Injectable, Logger } from "@nestjs/common";
import type {
  CatalogStatus,
  Locale,
  ProductChangeRequestSummary,
  ProductUpdateResult,
  StaffActor,
} from "@bd/contracts";
import type {
  BrandInput,
  CatalogStatusInput,
  CategoryInput,
  ProductCreateInput,
  ProductMediaInput,
  ProductOptionInput,
  ProductUpdateInput,
  ProductVariantInput,
  CatalogListQuery,
  ChangeRequestListQuery,
} from "@bd/validation";
import { productUpdateSchema } from "@bd/validation";

import { AUDIT_ACTIONS } from "../audit/audit.types.js";
import { AuditService } from "../audit/audit.service.js";
import { ENV } from "../config/env.provider.js";
import type { AppEnv } from "../config/env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  allowedTransitions,
  canTransition,
  planVariantReconciliation,
  publishBlockers,
  slugify,
  uniqueSlug,
  unknownOptionKeys,
} from "./catalog.domain.js";
import {
  approvalRequirement,
  describeChange,
  reviewProblem,
  type SignificantEditField,
} from "./product-approval.domain.js";
import {
  catalogConflict,
  catalogInvalid,
  catalogNotFound,
  invalidCatalogTransition,
  notPublishable,
} from "./catalog.errors.js";
import { resolveTranslation } from "@bd/contracts";

type Translations = CategoryInput["translations"];

interface BuiltTranslation {
  locale: Locale;
  name: string;
  slug: string;
  description: string;
  metaTitle: string | null;
  metaDescription: string | null;
}

/**
 * Write model for the catalog.
 *
 * Every mutation is audited with a before/after summary, every slug is generated
 * per locale, and the publishing transitions come from `catalog.domain.ts` so the
 * same rules apply to the API, an import and a future scheduled publish.
 */
@Injectable()
export class CatalogAdminService {
  private readonly logger = new Logger("CatalogAdminService");

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  // --- Categories -----------------------------------------------------------

  async listCategories(): Promise<
    {
      id: string;
      slug: string;
      name: string;
      status: CatalogStatus;
      parentId: string | null;
      sortOrder: number;
      updatedAt: string;
    }[]
  > {
    const rows = await this.prisma.category.findMany({
      where: { deletedAt: null },
      include: { translations: true },
      orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }],
    });
    return rows.map((row) => {
      const translation = resolveTranslation(row.translations, "en");
      return {
        id: row.id,
        slug: translation?.slug ?? "",
        name: translation?.name ?? "",
        status: row.status as CatalogStatus,
        parentId: row.parentId,
        sortOrder: row.sortOrder,
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async createCategory(
    actor: StaffActor,
    input: CategoryInput,
  ): Promise<{ id: string; status: CatalogStatus }> {
    await this.assertTranslationsUniquePerLocale(input.translations);
    if (input.parentId) await this.getCategoryRow(input.parentId);
    const translations = await this.buildTranslations("category", input.translations);

    const created = await this.guardUnique(() =>
      this.prisma.category.create({
        data: {
          parentId: input.parentId ?? null,
          sortOrder: input.sortOrder,
          translations: { create: translations },
        },
      }),
    );

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.categoryCreated,
      entityType: "category",
      entityId: created.id,
      summary: `Created category ${translations[0]?.name ?? created.id}`,
      after: { parentId: created.parentId, sortOrder: created.sortOrder },
    });

    return { id: created.id, status: created.status as CatalogStatus };
  }

  async updateCategory(
    actor: StaffActor,
    id: string,
    input: Partial<CategoryInput>,
  ): Promise<{ id: string; status: CatalogStatus }> {
    const existing = await this.getCategoryRow(id);
    if (input.translations) await this.assertTranslationsUniquePerLocale(input.translations);
    if (input.parentId !== undefined && input.parentId !== null) {
      if (input.parentId === id) {
        throw catalogConflict("CATEGORY_CYCLE", "A category cannot be its own parent.");
      }
      await this.assertNotDescendant(id, input.parentId);
    }

    const translations = input.translations
      ? await this.buildTranslations("category", input.translations, id)
      : [];

    await this.guardUnique(async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.category.update({
          where: { id },
          data: {
            ...(input.parentId !== undefined ? { parentId: input.parentId ?? null } : {}),
            ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          },
        });
        for (const translation of translations) {
          await tx.categoryTranslation.upsert({
            where: { categoryId_locale: { categoryId: id, locale: translation.locale } },
            create: { categoryId: id, ...translation },
            update: translation,
          });
        }
      });
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.categoryUpdated,
      entityType: "category",
      entityId: id,
      summary: `Updated category ${translations[0]?.name ?? id}`,
      before: { parentId: existing.parentId, sortOrder: existing.sortOrder },
      after: {
        parentId: input.parentId !== undefined ? (input.parentId ?? null) : existing.parentId,
        sortOrder: input.sortOrder ?? existing.sortOrder,
      },
    });

    return { id, status: existing.status as CatalogStatus };
  }

  async setCategoryStatus(
    actor: StaffActor,
    id: string,
    input: CatalogStatusInput,
  ): Promise<{ id: string; status: CatalogStatus }> {
    const existing = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      include: { translations: true },
    });
    if (!existing) throw catalogNotFound("Category");

    const from = existing.status as CatalogStatus;
    if (!canTransition(from, input.status)) throw invalidCatalogTransition(from, input.status);
    if (input.status === "PUBLISHED") {
      if (!existing.translations.some((translation) => translation.locale === "en")) {
        throw catalogInvalid("Add an English name before publishing.", "translations");
      }
    }

    await this.prisma.category.update({
      where: { id },
      data: {
        status: input.status,
        ...(input.status === "PUBLISHED" && !existing.publishedAt
          ? { publishedAt: new Date() }
          : {}),
      },
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.categoryStatusChanged,
      entityType: "category",
      entityId: id,
      summary: `Category moved ${from} → ${input.status}`,
      metadata: { from, to: input.status, note: input.note ?? null },
    });

    return { id, status: input.status };
  }

  async deleteCategory(actor: StaffActor, id: string): Promise<{ id: string }> {
    await this.getCategoryRow(id);
    const [children, products] = await Promise.all([
      this.prisma.category.count({ where: { parentId: id, deletedAt: null } }),
      this.prisma.productCategory.count({
        where: { categoryId: id, product: { deletedAt: null } },
      }),
    ]);
    if (children > 0) {
      throw catalogConflict("CATEGORY_HAS_CHILDREN", "Move or delete the child categories first.");
    }
    if (products > 0) {
      throw catalogConflict(
        "CATEGORY_IN_USE",
        "Move the products in this category to another category first.",
      );
    }

    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), status: "ARCHIVED" },
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.categoryDeleted,
      entityType: "category",
      entityId: id,
      summary: "Archived and removed category",
    });
    return { id };
  }

  // --- Brands ---------------------------------------------------------------

  async listBrands(): Promise<
    { id: string; name: string; slug: string; status: CatalogStatus; updatedAt: string }[]
  > {
    const rows = await this.prisma.brand.findMany({
      where: { deletedAt: null },
      include: { translations: true },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => {
      const translation = resolveTranslation(row.translations, "en");
      return {
        id: row.id,
        name: translation?.name ?? "",
        slug: translation?.slug ?? "",
        status: row.status as CatalogStatus,
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async createBrand(actor: StaffActor, input: BrandInput): Promise<{ id: string }> {
    await this.assertTranslationsUniquePerLocale(input.translations);
    const translations = await this.buildTranslations("brand", input.translations);
    const created = await this.guardUnique(() =>
      this.prisma.brand.create({
        data: {
          logoKey: input.logoKey ?? null,
          websiteUrl: input.websiteUrl ?? null,
          translations: { create: translations },
        },
      }),
    );
    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.brandCreated,
      entityType: "brand",
      entityId: created.id,
      summary: `Created brand ${translations[0]?.name ?? created.id}`,
    });
    return { id: created.id };
  }

  async updateBrand(
    actor: StaffActor,
    id: string,
    input: Partial<BrandInput>,
  ): Promise<{ id: string }> {
    const existing = await this.prisma.brand.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw catalogNotFound("Brand");
    if (input.translations) await this.assertTranslationsUniquePerLocale(input.translations);
    const translations = input.translations
      ? await this.buildTranslations("brand", input.translations, id)
      : [];

    await this.guardUnique(async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.brand.update({
          where: { id },
          data: {
            ...(input.logoKey !== undefined ? { logoKey: input.logoKey ?? null } : {}),
            ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl ?? null } : {}),
          },
        });
        for (const translation of translations) {
          await tx.brandTranslation.upsert({
            where: { brandId_locale: { brandId: id, locale: translation.locale } },
            create: { brandId: id, ...translation },
            update: translation,
          });
        }
      });
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.brandUpdated,
      entityType: "brand",
      entityId: id,
      summary: `Updated brand ${translations[0]?.name ?? id}`,
    });
    return { id };
  }

  async setBrandStatus(
    actor: StaffActor,
    id: string,
    input: CatalogStatusInput,
  ): Promise<{ id: string; status: CatalogStatus }> {
    const existing = await this.prisma.brand.findFirst({
      where: { id, deletedAt: null },
      include: { translations: true },
    });
    if (!existing) throw catalogNotFound("Brand");
    const from = existing.status as CatalogStatus;
    if (!canTransition(from, input.status)) throw invalidCatalogTransition(from, input.status);
    if (
      input.status === "PUBLISHED" &&
      !existing.translations.some((translation) => translation.locale === "en")
    ) {
      throw catalogInvalid("Add an English name before publishing.", "translations");
    }

    await this.prisma.brand.update({ where: { id }, data: { status: input.status } });
    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.brandStatusChanged,
      entityType: "brand",
      entityId: id,
      summary: `Brand moved ${from} → ${input.status}`,
      metadata: { from, to: input.status },
    });
    return { id, status: input.status };
  }

  async deleteBrand(actor: StaffActor, id: string): Promise<{ id: string }> {
    const existing = await this.prisma.brand.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw catalogNotFound("Brand");
    const products = await this.prisma.product.count({ where: { brandId: id, deletedAt: null } });
    if (products > 0) {
      throw catalogConflict("BRAND_IN_USE", "Change the brand on its products before deleting it.");
    }
    await this.prisma.brand.update({
      where: { id },
      data: { deletedAt: new Date(), status: "ARCHIVED" },
    });
    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.brandDeleted,
      entityType: "brand",
      entityId: id,
      summary: "Archived and removed brand",
    });
    return { id };
  }

  // --- Products -------------------------------------------------------------

  async listProducts(
    query: CatalogListQuery & { status?: CatalogStatus },
  ): Promise<{ items: unknown[]; nextCursor: string | null }> {
    const cursor = decodeAdminCursor(query.cursor);
    const mediaBase = this.env.MEDIA_PUBLIC_BASE_URL ?? null;

    const rows = await this.prisma.product.findMany({
      where: {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.q
          ? {
              translations: {
                some: { name: { contains: query.q, mode: "insensitive" as const } },
              },
            }
          : {}),
        ...(cursor
          ? {
              OR: [
                { updatedAt: { lt: cursor.updatedAt } },
                { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: {
        translations: true,
        brand: { include: { translations: true } },
        variants: { orderBy: { pricePoisha: "asc" } },
        media: { orderBy: { position: "asc" }, take: 1 },
        categories: { include: { category: { include: { translations: true } } } },
        _count: { select: { variants: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      items: page.map((row) => {
        const translation = resolveTranslation(row.translations, query.locale);
        const cheapest = [...row.variants]
          .filter((variant) => variant.status === "ACTIVE")
          .sort((a, b) => a.pricePoisha - b.pricePoisha)[0];
        const image = row.media[0];
        const brand = row.brand;
        const brandTranslation = brand
          ? resolveTranslation(brand.translations, query.locale)
          : null;
        const primary =
          row.categories.find((entry) => entry.isPrimary) ?? row.categories[0] ?? null;
        const categoryTranslation = primary
          ? resolveTranslation(primary.category.translations, query.locale)
          : null;

        return {
          id: row.id,
          code: row.code,
          slug: translation?.slug ?? "",
          name: translation?.name ?? "",
          shortDescription: translation?.shortDescription ?? "",
          status: row.status,
          priceFromPoisha: cheapest?.pricePoisha ?? null,
          compareAtPricePoisha: cheapest?.compareAtPricePoisha ?? null,
          brand: brand
            ? {
                id: brand.id,
                name: brandTranslation?.name ?? "",
                slug: brandTranslation?.slug ?? "",
                logoUrl:
                  brand.logoKey && mediaBase
                    ? `${mediaBase.replace(/\/+$/, "")}/${brand.logoKey.replace(/^\/+/, "")}`
                    : null,
                websiteUrl: brand.websiteUrl,
              }
            : null,
          primaryCategory: categoryTranslation
            ? { slug: categoryTranslation.slug, name: categoryTranslation.name }
            : null,
          variantCount: row._count.variants,
          updatedAt: row.updatedAt.toISOString(),
          image: image ? { storageKey: image.storageKey } : null,
        };
      }),
      nextCursor:
        rows.length > query.limit && last
          ? encodeAdminCursor({ updatedAt: last.updatedAt, id: last.id })
          : null,
    };
  }

  async getProduct(id: string): Promise<{
    id: string;
    code: string;
    status: CatalogStatus;
    brandId: string | null;
    translations: {
      locale: Locale;
      name: string;
      slug: string;
      description: string;
      metaTitle: string | null;
      metaDescription: string | null;
    }[];
    categories: { categoryId: string; isPrimary: boolean }[];
    options: ProductOptionInput[];
    variants: (Omit<ProductVariantInput, "optionKeys"> & { id: string; optionKeys: string[] })[];
  }> {
    const row = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        translations: true,
        categories: true,
        variants: { orderBy: { position: "asc" }, include: { optionValues: true } },
        options: {
          orderBy: { sortOrder: "asc" },
          include: {
            translations: true,
            values: { orderBy: { sortOrder: "asc" }, include: { translations: true } },
          },
        },
      },
    });
    if (!row) throw catalogNotFound("Product");

    const optionValueKey = new Map<string, string>();
    const options: ProductOptionInput[] = row.options.map((option) => ({
      code: option.code,
      sortOrder: option.sortOrder,
      translations: option.translations.map((translation) => ({
        locale: translation.locale as Locale,
        name: translation.name,
      })),
      values: option.values.map((value) => {
        optionValueKey.set(value.id, `${option.code}:${value.code}`);
        return {
          code: value.code,
          translations: value.translations.map((translation) => ({
            locale: translation.locale as Locale,
            name: translation.name,
          })),
        };
      }),
    }));

    return {
      id: row.id,
      code: row.code,
      status: row.status as CatalogStatus,
      brandId: row.brandId,
      translations: row.translations.map((translation) => ({
        locale: translation.locale as Locale,
        name: translation.name,
        slug: translation.slug,
        description: translation.description,
        metaTitle: translation.metaTitle,
        metaDescription: translation.metaDescription,
      })),
      categories: row.categories.map((entry) => ({
        categoryId: entry.categoryId,
        isPrimary: entry.isPrimary,
      })),
      options,
      variants: row.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        pricePoisha: variant.pricePoisha,
        compareAtPricePoisha: variant.compareAtPricePoisha,
        weightGrams: variant.weightGrams,
        status: variant.status as "ACTIVE" | "INACTIVE",
        optionKeys: variant.optionValues.map(
          (entry) => optionValueKey.get(entry.optionValueId) ?? "",
        ),
      })),
    };
  }

  async createProduct(
    actor: StaffActor,
    input: ProductCreateInput,
  ): Promise<{ id: string; status: CatalogStatus }> {
    await this.assertTranslationsUniquePerLocale(input.translations);
    await this.assertCategoriesExist(input.categoryIds);
    this.assertOptionKeys(input.options, input.variants);
    const translations = await this.buildTranslations("product", input.translations);

    const created = await this.guardUnique(() =>
      this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            code: input.code,
            brandId: input.brandId ?? null,
            createdById: actor.employeeId,
            updatedById: actor.employeeId,
            translations: {
              create: translations.map((translation) => ({
                locale: translation.locale,
                name: translation.name,
                slug: translation.slug,
                shortDescription: "",
                description: translation.description,
                metaTitle: translation.metaTitle,
                metaDescription: translation.metaDescription,
              })),
            },
            categories: {
              create: input.categoryIds.map((categoryId) => ({
                categoryId,
                isPrimary: categoryId === input.primaryCategoryId,
              })),
            },
            options: {
              create: input.options.map((option) => ({
                code: option.code,
                sortOrder: option.sortOrder,
                translations: { create: option.translations },
                values: {
                  create: option.values.map((value) => ({
                    code: value.code,
                    translations: { create: value.translations },
                  })),
                },
              })),
            },
          },
          include: { options: { include: { values: true } } },
        });

        await this.writeVariants(tx, product.id, input.variants, product.options);
        return product;
      }),
    );

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.productCreated,
      entityType: "product",
      entityId: created.id,
      summary: `Created product ${input.code}`,
      metadata: { variants: input.variants.length },
    });

    return { id: created.id, status: created.status as CatalogStatus };
  }

  async updateProduct(
    actor: StaffActor,
    id: string,
    input: ProductUpdateInput,
  ): Promise<ProductUpdateResult> {
    const existing = await this.requireProduct(id);
    await this.validateProductUpdate(input);

    // A published product is the live storefront. Significant edits are queued so
    // the approved version stays up until a publisher reviews them (ADR-023).
    const requirement = approvalRequirement(existing.status as CatalogStatus, input);
    if (requirement.required) {
      const request = await this.queueChangeRequest(
        actor,
        id,
        existing.code,
        input,
        requirement.fields,
      );
      return {
        id,
        status: existing.status as CatalogStatus,
        applied: false,
        changeRequestId: request.id,
      };
    }

    await this.applyUpdate(actor, id, input);

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.productUpdated,
      entityType: "product",
      entityId: id,
      summary: `Updated product ${existing.code}`,
      metadata: { fields: Object.keys(input) },
    });

    return { id, status: existing.status as CatalogStatus, applied: true, changeRequestId: null };
  }

  async setProductStatus(
    actor: StaffActor,
    id: string,
    input: CatalogStatusInput,
  ): Promise<{ id: string; status: CatalogStatus }> {
    const existing = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        translations: true,
        variants: true,
      },
    });
    if (!existing) throw catalogNotFound("Product");

    const from = existing.status as CatalogStatus;
    if (!canTransition(from, input.status)) throw invalidCatalogTransition(from, input.status);

    if (input.status === "PUBLISHED") {
      const blockers = publishBlockers({
        translations: existing.translations.map((translation) => ({
          locale: translation.locale as Locale,
          name: translation.name,
          slug: translation.slug,
        })),
        variants: existing.variants.map((variant) => ({
          sku: variant.sku,
          status: variant.status as "ACTIVE" | "INACTIVE",
          pricePoisha: variant.pricePoisha,
          compareAtPricePoisha: variant.compareAtPricePoisha,
        })),
      });
      if (blockers.length > 0) throw notPublishable(blockers);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          status: input.status,
          ...(input.status === "PUBLISHED" && !existing.publishedAt
            ? { publishedAt: new Date() }
            : {}),
        },
      });

      if (input.status === "PUBLISHED") {
        const snapshot = await tx.product.findUniqueOrThrow({
          where: { id },
          include: {
            translations: true,
            categories: true,
            variants: true,
            options: {
              include: { translations: true, values: { include: { translations: true } } },
            },
            media: true,
          },
        });
        const last = await tx.productRevision.findFirst({
          where: { productId: id },
          orderBy: { revisionNumber: "desc" },
          select: { revisionNumber: true },
        });
        await tx.productRevision.create({
          data: {
            productId: id,
            revisionNumber: (last?.revisionNumber ?? 0) + 1,
            snapshot: JSON.parse(JSON.stringify(snapshot)) as object,
            publishedById: actor.employeeId,
          },
        });
      }
    });

    await this.audit.recordStaffAction(actor, {
      action:
        input.status === "PUBLISHED"
          ? AUDIT_ACTIONS.productPublished
          : AUDIT_ACTIONS.productStatusChanged,
      entityType: "product",
      entityId: id,
      summary: `Product ${existing.code} moved ${from} → ${input.status}`,
      metadata: { from, to: input.status, note: input.note ?? null },
    });

    return { id, status: input.status };
  }

  async deleteProduct(actor: StaffActor, id: string): Promise<{ id: string }> {
    const existing = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw catalogNotFound("Product");
    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), status: "ARCHIVED", updatedById: actor.employeeId },
    });
    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.productDeleted,
      entityType: "product",
      entityId: id,
      summary: `Archived and removed product ${existing.code}`,
    });
    return { id };
  }

  async addMedia(
    actor: StaffActor,
    productId: string,
    input: ProductMediaInput,
  ): Promise<{ id: string }> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) throw catalogNotFound("Product");

    const created = await this.guardUnique(() =>
      this.prisma.productMedia.create({
        data: {
          productId,
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          width: input.width,
          height: input.height,
          altEn: input.altEn ?? null,
          altBn: input.altBn ?? null,
          position: input.position,
        },
      }),
    );

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.mediaAdded,
      entityType: "product_media",
      entityId: created.id,
      summary: `Added media ${input.storageKey}`,
      metadata: { productId },
    });
    return { id: created.id };
  }

  async removeMedia(
    actor: StaffActor,
    productId: string,
    mediaId: string,
  ): Promise<{ id: string }> {
    const media = await this.prisma.productMedia.findFirst({
      where: { id: mediaId, productId },
    });
    if (!media) throw catalogNotFound("Media");
    await this.prisma.productMedia.delete({ where: { id: mediaId } });
    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.mediaRemoved,
      entityType: "product_media",
      entityId: mediaId,
      summary: `Removed media ${media.storageKey}`,
      metadata: { productId },
    });
    return { id: mediaId };
  }

  // --- Significant-edit approvals (P3-15) -----------------------------------

  async listChangeRequests(query: ChangeRequestListQuery): Promise<{
    items: ProductChangeRequestSummary[];
    nextCursor: string | null;
  }> {
    const cursor = decodeAdminCursor(query.cursor);
    const rows = await this.prisma.productChangeRequest.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(cursor
          ? {
              OR: [
                { requestedAt: { lt: cursor.updatedAt } },
                { requestedAt: cursor.updatedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: {
        product: {
          select: {
            code: true,
            translations: { where: { locale: "en" }, select: { name: true } },
          },
        },
      },
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const employeeIds = [
      ...new Set(
        page
          .flatMap((row) => [row.requestedById, row.reviewedById])
          .filter((value): value is string => typeof value === "string"),
      ),
    ];
    const employees =
      employeeIds.length > 0
        ? await this.prisma.employee.findMany({
            where: { id: { in: employeeIds } },
            select: { id: true, employeeCode: true },
          })
        : [];
    const codeById = new Map(employees.map((employee) => [employee.id, employee.employeeCode]));

    return {
      items: page.map((row) => ({
        id: row.id,
        productId: row.productId,
        productCode: row.product.code,
        productName: row.product.translations[0]?.name ?? "",
        status: row.status as ProductChangeRequestSummary["status"],
        summary: row.summary,
        changedFields: row.changedFields,
        note: row.note,
        requestedById: row.requestedById,
        requestedByCode: codeById.get(row.requestedById) ?? null,
        requestedAt: row.requestedAt.toISOString(),
        reviewedById: row.reviewedById,
        reviewedByCode: row.reviewedById ? (codeById.get(row.reviewedById) ?? null) : null,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        reviewNote: row.reviewNote,
      })),
      nextCursor:
        rows.length > query.limit && last
          ? encodeAdminCursor({ updatedAt: last.requestedAt, id: last.id })
          : null,
    };
  }

  /**
   * Applies the stored payload to the live product and marks the request
   * approved in one transaction, so a failure cannot leave a request that says
   * "approved" while the storefront still shows the old text.
   */
  async approveChangeRequest(
    actor: StaffActor,
    requestId: string,
    note?: string,
  ): Promise<{ id: string; status: "APPROVED" }> {
    const request = await this.getChangeRequestRow(requestId);
    const problem = reviewProblem(request.status);
    if (problem) throw catalogConflict("REQUEST_NOT_PENDING", problem);

    const parsed = productUpdateSchema.safeParse(request.payload);
    if (!parsed.success) {
      throw catalogInvalid(
        "The stored change no longer matches the editor's form. Ask the requester to submit it again.",
        "payload",
      );
    }
    // Re-check against today's catalog: a category may have been deleted since.
    await this.validateProductUpdate(parsed.data);

    await this.guardUnique(() =>
      this.prisma.$transaction(async (tx) => {
        const claimed = await tx.productChangeRequest.updateMany({
          where: { id: requestId, status: "PENDING" },
          data: {
            status: "APPROVED",
            reviewedById: actor.employeeId,
            reviewedAt: new Date(),
            reviewNote: note ?? null,
          },
        });
        if (claimed.count === 0) {
          throw catalogConflict("REQUEST_NOT_PENDING", "That change was already reviewed.");
        }
        await this.applyUpdate(actor, request.productId, parsed.data, tx);
        await this.writeRevision(tx, request.productId, actor.employeeId);
      }),
    );

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.productChangeApproved,
      entityType: "product_change_request",
      entityId: requestId,
      summary: `Approved a change to ${request.product.code}`,
      metadata: {
        productId: request.productId,
        changedFields: request.changedFields,
        note: note ?? null,
      },
    });

    return { id: requestId, status: "APPROVED" };
  }

  /** The live product is untouched; the editor is told why it was refused. */
  async rejectChangeRequest(
    actor: StaffActor,
    requestId: string,
    note: string,
  ): Promise<{ id: string; status: "REJECTED" }> {
    const request = await this.getChangeRequestRow(requestId);
    const updated = await this.prisma.productChangeRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: {
        status: "REJECTED",
        reviewedById: actor.employeeId,
        reviewedAt: new Date(),
        reviewNote: note,
      },
    });
    if (updated.count === 0) {
      throw catalogConflict(
        "REQUEST_NOT_PENDING",
        reviewProblem(request.status) ?? "That change was already reviewed.",
      );
    }

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.productChangeRejected,
      entityType: "product_change_request",
      entityId: requestId,
      summary: `Rejected a change to ${request.product.code}`,
      metadata: { productId: request.productId, note },
    });

    return { id: requestId, status: "REJECTED" };
  }

  private async getChangeRequestRow(id: string) {
    const row = await this.prisma.productChangeRequest.findUnique({
      where: { id },
      include: { product: { select: { id: true, code: true, deletedAt: true } } },
    });
    if (!row || row.product.deletedAt) throw catalogNotFound("Change request");
    return row;
  }

  private async queueChangeRequest(
    actor: StaffActor,
    productId: string,
    productCode: string,
    input: ProductUpdateInput,
    fields: readonly SignificantEditField[],
  ): Promise<{ id: string }> {
    try {
      const created = await this.prisma.productChangeRequest.create({
        data: {
          productId,
          summary: describeChange(fields),
          changedFields: [...fields],
          payload: JSON.parse(JSON.stringify(input)) as Prisma.InputJsonValue,
          requestedById: actor.employeeId,
        },
      });

      await this.audit.recordStaffAction(actor, {
        action: AUDIT_ACTIONS.productChangeRequested,
        entityType: "product_change_request",
        entityId: created.id,
        summary: `Queued a change to published product ${productCode}`,
        metadata: { productId, changedFields: [...fields] },
      });

      return { id: created.id };
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw catalogConflict(
          "CHANGE_ALREADY_PENDING",
          "This product already has a change waiting for approval. Ask a publisher to review it first.",
        );
      }
      throw error;
    }
  }

  // --- Update internals -----------------------------------------------------

  private async requireProduct(
    id: string,
  ): Promise<{ id: string; code: string; status: string; publishedAt: Date | null }> {
    const row = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true, status: true, publishedAt: true },
    });
    if (!row) throw catalogNotFound("Product");
    return row;
  }

  private async validateProductUpdate(input: ProductUpdateInput): Promise<void> {
    if (input.translations) await this.assertTranslationsUniquePerLocale(input.translations);
    if (input.categoryIds) await this.assertCategoriesExist(input.categoryIds);
    if (
      input.categoryIds &&
      input.primaryCategoryId &&
      !input.categoryIds.includes(input.primaryCategoryId)
    ) {
      throw catalogInvalid(
        "The primary category must be one of the selected categories.",
        "primaryCategoryId",
      );
    }
    if (input.options && input.variants) this.assertOptionKeys(input.options, input.variants);
  }

  /**
   * Applies an already-validated update. Passing `tx` lets approval apply the
   * payload and flip the request's status in one transaction.
   */
  private async applyUpdate(
    actor: StaffActor,
    id: string,
    input: ProductUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const translations = input.translations
      ? await this.buildTranslations("product", input.translations, id)
      : [];

    const run = async (db: Prisma.TransactionClient): Promise<void> => {
      await db.product.update({
        where: { id },
        data: {
          updatedById: actor.employeeId,
          ...(input.brandId !== undefined ? { brandId: input.brandId ?? null } : {}),
        },
      });

      for (const translation of translations) {
        await db.productTranslation.upsert({
          where: { productId_locale: { productId: id, locale: translation.locale } },
          create: {
            productId: id,
            locale: translation.locale,
            name: translation.name,
            slug: translation.slug,
            shortDescription: "",
            description: translation.description,
            metaTitle: translation.metaTitle,
            metaDescription: translation.metaDescription,
          },
          update: {
            name: translation.name,
            slug: translation.slug,
            description: translation.description,
            metaTitle: translation.metaTitle,
            metaDescription: translation.metaDescription,
          },
        });
      }

      if (input.categoryIds && input.categoryIds.length > 0) {
        const categoryIds = input.categoryIds;
        const current = await db.productCategory.findFirst({
          where: { productId: id, isPrimary: true },
          select: { categoryId: true },
        });
        const primary =
          input.primaryCategoryId ??
          (current && categoryIds.includes(current.categoryId)
            ? current.categoryId
            : categoryIds[0]);
        await db.productCategory.deleteMany({ where: { productId: id } });
        await db.productCategory.createMany({
          data: categoryIds.map((categoryId) => ({
            productId: id,
            categoryId,
            isPrimary: categoryId === primary,
          })),
        });
      }

      if (input.options && input.variants) {
        // Options are replaced, variants are reconciled by SKU (P4-07): a variant
        // row carries the stock level, so deleting it would delete its stock.
        const options = await this.replaceOptions(db, id, input.options);
        await this.reconcileVariants(db, id, input.variants, options);
      }
    };

    if (tx) {
      await run(tx);
      return;
    }
    await this.guardUnique(() => this.prisma.$transaction(run));
  }

  private async replaceOptions(
    tx: Prisma.TransactionClient,
    productId: string,
    options: ProductOptionInput[],
  ): Promise<{ code: string; values: { id: string; code: string }[] }[]> {
    // Variant↔value links point at the old ids, so they are dropped first; the
    // variants themselves stay and are relinked below.
    await tx.variantOptionValue.deleteMany({ where: { variant: { productId } } });
    await tx.productOption.deleteMany({ where: { productId } });

    const created: { code: string; values: { id: string; code: string }[] }[] = [];
    for (const option of options) {
      const saved = await tx.productOption.create({
        data: {
          productId,
          code: option.code,
          sortOrder: option.sortOrder,
          translations: { create: option.translations },
          values: {
            create: option.values.map((value) => ({
              code: value.code,
              translations: { create: value.translations },
            })),
          },
        },
        include: { values: true },
      });
      created.push({
        code: saved.code,
        values: saved.values.map((value) => ({ id: value.id, code: value.code })),
      });
    }
    return created;
  }

  private async reconcileVariants(
    tx: Prisma.TransactionClient,
    productId: string,
    variants: ProductVariantInput[],
    options: { code: string; values: { id: string; code: string }[] }[],
  ): Promise<void> {
    const existing = await tx.productVariant.findMany({
      where: { productId },
      select: {
        id: true,
        sku: true,
        stockLevel: { select: { onHand: true, reserved: true } },
      },
    });

    const plan = planVariantReconciliation(
      existing.map((variant) => ({
        sku: variant.sku,
        onHand: variant.stockLevel?.onHand ?? 0,
        reserved: variant.stockLevel?.reserved ?? 0,
      })),
      variants.map((variant) => variant.sku),
    );

    if (plan.blocked.length > 0) {
      throw catalogConflict(
        "VARIANT_IN_STOCK",
        `These variants still hold stock and cannot be removed: ${plan.blocked.join(
          ", ",
        )}. Set their quantity to zero or keep them inactive.`,
      );
    }

    const foreign = await tx.productVariant.findMany({
      where: { sku: { in: variants.map((variant) => variant.sku) }, productId: { not: productId } },
      select: { sku: true },
    });
    if (foreign.length > 0) {
      throw catalogConflict(
        "SKU_TAKEN",
        `These SKUs already belong to another product: ${foreign
          .map((variant) => variant.sku)
          .join(", ")}.`,
      );
    }

    const existingBySku = new Map(existing.map((variant) => [variant.sku.toUpperCase(), variant]));
    const removeIds = existing
      .filter((variant) => plan.remove.includes(variant.sku))
      .map((variant) => variant.id);
    if (removeIds.length > 0) {
      await tx.productVariant.deleteMany({ where: { id: { in: removeIds } } });
    }

    const valueIdByKey = new Map<string, string>();
    for (const option of options) {
      for (const value of option.values) {
        valueIdByKey.set(`${option.code}:${value.code}`, value.id);
      }
    }

    for (const [index, variant] of variants.entries()) {
      const data = {
        pricePoisha: variant.pricePoisha,
        compareAtPricePoisha: variant.compareAtPricePoisha ?? null,
        weightGrams: variant.weightGrams ?? null,
        status: variant.status,
        position: index,
      };
      const current = existingBySku.get(variant.sku.toUpperCase());
      const saved = current
        ? await tx.productVariant.update({ where: { id: current.id }, data, select: { id: true } })
        : await tx.productVariant.create({
            data: { productId, sku: variant.sku, ...data },
            select: { id: true },
          });

      const links = variant.optionKeys.map((key) => {
        const optionValueId = valueIdByKey.get(key);
        if (!optionValueId) {
          throw catalogInvalid(`${variant.sku}: unknown option ${key}`, "variants");
        }
        return { variantId: saved.id, optionValueId };
      });
      if (links.length > 0) {
        await tx.variantOptionValue.createMany({ data: links, skipDuplicates: true });
      }
    }
  }

  private async writeRevision(
    tx: Prisma.TransactionClient,
    productId: string,
    publishedById: string,
  ): Promise<void> {
    const snapshot = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      include: {
        translations: true,
        categories: true,
        variants: true,
        options: {
          include: { translations: true, values: { include: { translations: true } } },
        },
        media: true,
      },
    });
    const last = await tx.productRevision.findFirst({
      where: { productId },
      orderBy: { revisionNumber: "desc" },
      select: { revisionNumber: true },
    });
    await tx.productRevision.create({
      data: {
        productId,
        revisionNumber: (last?.revisionNumber ?? 0) + 1,
        snapshot: JSON.parse(JSON.stringify(snapshot)) as object,
        publishedById,
      },
    });
  }

  // --- Internals ------------------------------------------------------------

  private async writeVariants(
    tx: Prisma.TransactionClient,
    productId: string,
    variants: ProductVariantInput[],
    options: { code: string; values: { id: string; code: string }[] }[],
  ): Promise<void> {
    const valueIdByKey = new Map<string, string>();
    for (const option of options) {
      for (const value of option.values) {
        valueIdByKey.set(`${option.code}:${value.code}`, value.id);
      }
    }

    for (const [index, variant] of variants.entries()) {
      await tx.productVariant.create({
        data: {
          productId,
          sku: variant.sku,
          pricePoisha: variant.pricePoisha,
          compareAtPricePoisha: variant.compareAtPricePoisha ?? null,
          weightGrams: variant.weightGrams ?? null,
          status: variant.status,
          position: index,
          optionValues: {
            create: variant.optionKeys.map((key) => ({
              optionValueId: valueIdByKey.get(key) ?? "",
            })),
          },
        },
      });
    }
  }

  private async getCategoryRow(
    id: string,
  ): Promise<{ id: string; parentId: string | null; sortOrder: number; status: string }> {
    const row = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, parentId: true, sortOrder: true, status: true },
    });
    if (!row) throw catalogNotFound("Category");
    return row;
  }

  private async assertNotDescendant(id: string, parentId: string): Promise<void> {
    let current: string | null = parentId;
    for (let depth = 0; depth < 32 && current; depth += 1) {
      if (current === id) {
        throw catalogConflict(
          "CATEGORY_CYCLE",
          "A category cannot be moved inside one of its own descendants.",
        );
      }
      const row: { parentId: string | null } | null = await this.prisma.category.findUnique({
        where: { id: current },
        select: { parentId: true },
      });
      current = row?.parentId ?? null;
    }
  }

  private async assertCategoriesExist(ids: string[]): Promise<void> {
    const count = await this.prisma.category.count({
      where: { id: { in: ids }, deletedAt: null },
    });
    if (count !== ids.length) {
      throw catalogInvalid("Choose categories that exist and are not deleted.", "categoryIds");
    }
  }

  private assertOptionKeys(options: ProductOptionInput[], variants: ProductVariantInput[]): void {
    const problems = unknownOptionKeys(options, variants);
    if (problems.length > 0) throw catalogInvalid(problems[0] ?? "Invalid option", "variants");
  }

  private async assertTranslationsUniquePerLocale(
    translations: readonly { locale: Locale }[],
  ): Promise<void> {
    const locales = translations.map((translation) => translation.locale);
    if (new Set(locales).size !== locales.length) {
      throw catalogInvalid("Each language can appear only once.", "translations");
    }
  }

  private async buildTranslations(
    kind: "category" | "brand" | "product",
    inputs: Translations,
    excludeId?: string,
  ): Promise<BuiltTranslation[]> {
    const built: BuiltTranslation[] = [];
    for (const input of inputs) {
      const taken = await this.takenSlugs(kind, input.locale, excludeId);
      const base = input.slug?.trim() || slugify(input.name);
      const slug = uniqueSlug(base, taken);
      built.push({
        locale: input.locale,
        name: input.name,
        slug,
        description: input.description ?? "",
        metaTitle: input.metaTitle ?? null,
        metaDescription: input.metaDescription ?? null,
      });
    }
    return built;
  }

  private async takenSlugs(
    kind: "category" | "brand" | "product",
    locale: Locale,
    excludeId?: string,
  ): Promise<Set<string>> {
    if (kind === "category") {
      const rows = await this.prisma.categoryTranslation.findMany({
        where: { locale, ...(excludeId ? { categoryId: { not: excludeId } } : {}) },
        select: { slug: true },
      });
      return new Set(rows.map((row) => row.slug));
    }
    if (kind === "brand") {
      const rows = await this.prisma.brandTranslation.findMany({
        where: { locale, ...(excludeId ? { brandId: { not: excludeId } } : {}) },
        select: { slug: true },
      });
      return new Set(rows.map((row) => row.slug));
    }
    const rows = await this.prisma.productTranslation.findMany({
      where: { locale, ...(excludeId ? { productId: { not: excludeId } } : {}) },
      select: { slug: true },
    });
    return new Set(rows.map((row) => row.slug));
  }

  /**
   * Turns a unique-constraint violation into the documented 409 instead of a
   * 500. Two concurrent creates can still collide on a slug or SKU even after
   * the pre-check, and the client should be told to pick another name.
   */
  private async guardUnique<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P2002") {
        throw catalogConflict(
          "CATALOG_DUPLICATE",
          "That name, code or SKU is already used. Try a different one.",
        );
      }
      throw error;
    }
  }
}

export function encodeAdminCursor(value: { updatedAt: Date; id: string }): string {
  return Buffer.from(`${value.updatedAt.toISOString()}|${value.id}`, "utf8").toString("base64url");
}

export function decodeAdminCursor(cursor: string | undefined): {
  updatedAt: Date;
  id: string;
} | null {
  if (!cursor) return null;
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    if (!iso || !id) return null;
    const updatedAt = new Date(iso);
    if (Number.isNaN(updatedAt.getTime())) return null;
    return { updatedAt, id };
  } catch {
    return null;
  }
}

export { allowedTransitions };
