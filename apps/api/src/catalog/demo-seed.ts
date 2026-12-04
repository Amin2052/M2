import type { PrismaClient } from "../generated/prisma/client.js";

import { DEMO_BRAND, DEMO_CATEGORIES, DEMO_PRODUCTS } from "./demo-catalog.js";

export interface DemoSeedResult {
  categories: number;
  brand: boolean;
  products: number;
  skipped: number;
}

/**
 * Writes the labelled demo catalog. Idempotent: categories and the brand use
 * fixed ids and their translations are upserted; a product whose code already
 * exists is left untouched, so re-running never duplicates or overwrites edits.
 *
 * Everything is published directly, because the seed does not have a staff
 * session. Publishing through the API would need credentials, which the agent is
 * not allowed to create (AGENTS.md P9).
 */
export async function runDemoSeed(prisma: PrismaClient): Promise<DemoSeedResult> {
  const now = new Date();
  const result: DemoSeedResult = { categories: 0, brand: false, products: 0, skipped: 0 };

  for (const category of DEMO_CATEGORIES) {
    await prisma.category.upsert({
      where: { id: category.id },
      create: {
        id: category.id,
        parentId: null,
        sortOrder: category.sortOrder,
        status: "PUBLISHED",
        publishedAt: now,
      },
      update: { status: "PUBLISHED", publishedAt: now, deletedAt: null },
    });

    for (const translation of category.translations) {
      await prisma.categoryTranslation.upsert({
        where: {
          categoryId_locale: { categoryId: category.id, locale: translation.locale },
        },
        create: {
          categoryId: category.id,
          locale: translation.locale,
          name: translation.name,
          slug: translation.slug ?? translation.name,
          description: translation.description ?? "",
          metaTitle: translation.metaTitle ?? null,
          metaDescription: translation.metaDescription ?? null,
        },
        update: {
          name: translation.name,
          description: translation.description ?? "",
          metaTitle: translation.metaTitle ?? null,
          metaDescription: translation.metaDescription ?? null,
        },
      });
    }
    result.categories += 1;
  }

  await prisma.brand.upsert({
    where: { id: DEMO_BRAND.id },
    create: {
      id: DEMO_BRAND.id,
      status: "PUBLISHED",
      logoKey: DEMO_BRAND.logoKey ?? null,
      websiteUrl: DEMO_BRAND.websiteUrl ?? null,
    },
    update: { status: "PUBLISHED", deletedAt: null },
  });
  for (const translation of DEMO_BRAND.translations) {
    await prisma.brandTranslation.upsert({
      where: { brandId_locale: { brandId: DEMO_BRAND.id, locale: translation.locale } },
      create: {
        brandId: DEMO_BRAND.id,
        locale: translation.locale,
        name: translation.name,
        slug: translation.slug ?? translation.name,
      },
      update: { name: translation.name },
    });
  }
  result.brand = true;

  for (const demo of DEMO_PRODUCTS) {
    const existing = await prisma.product.findUnique({
      where: { code: demo.code },
      select: { id: true },
    });
    if (existing) {
      result.skipped += 1;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          code: demo.code,
          brandId: demo.input.brandId ?? null,
          status: "PUBLISHED",
          publishedAt: now,
          translations: {
            create: demo.input.translations.map((translation) => ({
              locale: translation.locale,
              name: translation.name,
              slug: translation.slug ?? translation.name,
              shortDescription: "",
              description: translation.description ?? "",
              metaTitle: translation.metaTitle ?? null,
              metaDescription: translation.metaDescription ?? null,
            })),
          },
          categories: {
            create: demo.input.categoryIds.map((categoryId) => ({
              categoryId,
              isPrimary: categoryId === demo.input.primaryCategoryId,
            })),
          },
          options: {
            create: demo.input.options.map((option) => ({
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

      const valueIdByKey = new Map<string, string>();
      for (const option of product.options) {
        for (const value of option.values) {
          valueIdByKey.set(`${option.code}:${value.code}`, value.id);
        }
      }

      for (const [index, variant] of demo.input.variants.entries()) {
        await tx.productVariant.create({
          data: {
            productId: product.id,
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

      await tx.productRevision.create({
        data: {
          productId: product.id,
          revisionNumber: 1,
          snapshot: {
            seeded: true,
            code: demo.code,
            translations: demo.input.translations,
            variants: demo.input.variants,
          },
        },
      });
    });

    result.products += 1;
  }

  return result;
}
