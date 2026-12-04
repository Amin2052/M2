import { describe, expect, it } from "vitest";
import { productCreateSchema } from "@bd/validation";

import {
  DEMO_BRAND,
  DEMO_CATEGORIES,
  DEMO_PRODUCTS,
  DEMO_SEED_FLAG,
  demoSeedRefusal,
} from "./demo-catalog.js";

describe("demo catalog data", () => {
  it("is labelled as demo in every visible name", () => {
    for (const product of DEMO_PRODUCTS) {
      for (const translation of product.input.translations) {
        expect(translation.name).toMatch(/demo|ডেমো/i);
      }
    }
    for (const category of DEMO_CATEGORIES) {
      for (const translation of category.translations) {
        expect(translation.name).toMatch(/demo|ডেমো/i);
      }
    }
  });

  it("is shaped exactly like an API product input", () => {
    for (const product of DEMO_PRODUCTS) {
      const parsed = productCreateSchema.safeParse(product.input);
      expect(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues)).toBe(true);
    }
  });

  it("keeps category slugs unique per locale", () => {
    for (const locale of ["en", "bn"] as const) {
      const slugs = DEMO_CATEGORIES.flatMap((category) =>
        category.translations.filter((t) => t.locale === locale).map((t) => t.slug),
      );
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it("keeps product slugs, codes and SKUs unique", () => {
    const slugs = DEMO_PRODUCTS.flatMap((product) =>
      product.input.translations.map((translation) => `${translation.locale}:${translation.slug}`),
    );
    expect(new Set(slugs).size).toBe(slugs.length);

    const codes = DEMO_PRODUCTS.map((product) => product.code);
    expect(new Set(codes).size).toBe(codes.length);

    const skus = DEMO_PRODUCTS.flatMap((product) =>
      product.input.variants.map((variant) => variant.sku),
    );
    expect(new Set(skus).size).toBe(skus.length);
  });

  it("points every variant at an option value the product declares", () => {
    for (const product of DEMO_PRODUCTS) {
      const known = new Set<string>();
      for (const option of product.input.options) {
        for (const value of option.values) known.add(`${option.code}:${value.code}`);
      }
      for (const variant of product.input.variants) {
        for (const key of variant.optionKeys) expect(known.has(key)).toBe(true);
      }
    }
  });

  it("references only demo categories, has a usable brand and positive prices", () => {
    const categoryIds = new Set(DEMO_CATEGORIES.map((category) => category.id));
    for (const product of DEMO_PRODUCTS) {
      for (const id of product.input.categoryIds) expect(categoryIds.has(id)).toBe(true);
      for (const variant of product.input.variants) {
        expect(Number.isInteger(variant.pricePoisha)).toBe(true);
        expect(variant.pricePoisha).toBeGreaterThan(0);
      }
    }
    expect(DEMO_BRAND.translations.map((entry) => entry.locale)).toEqual(["en", "bn"]);
  });
});

describe("demoSeedRefusal", () => {
  it("refuses in production even when the flag is set", () => {
    const reason = demoSeedRefusal({
      NODE_ENV: "production",
      [DEMO_SEED_FLAG]: "yes",
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    });
    expect(reason).toContain("production");
  });

  it("refuses without the explicit flag", () => {
    expect(demoSeedRefusal({ DATABASE_URL: "postgresql://u:p@localhost:5432/db" })).toContain(
      DEMO_SEED_FLAG,
    );
  });

  it("refuses without a database URL", () => {
    expect(demoSeedRefusal({ [DEMO_SEED_FLAG]: "yes" })).toContain("DATABASE_URL");
  });

  it("allows a local run that sets the flag and a database URL", () => {
    expect(
      demoSeedRefusal({
        NODE_ENV: "development",
        [DEMO_SEED_FLAG]: "yes",
        DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      }),
    ).toBeNull();
  });
});
