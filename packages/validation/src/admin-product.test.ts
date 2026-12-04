import { describe, expect, it } from "vitest";

import {
  buildProductPayload,
  emptyProductFormState,
  productToFormState,
  toPoisha,
  toTakaInput,
  type AdminProductFormState,
} from "./admin-product.js";

function state(overrides: Partial<AdminProductFormState> = {}): AdminProductFormState {
  return {
    ...emptyProductFormState,
    code: "PANJABI-NAVY",
    categoryIds: ["5a0f5f4e-8a3e-4b4e-9f49-2a3c6bcd1f11"],
    primaryCategoryId: "5a0f5f4e-8a3e-4b4e-9f49-2a3c6bcd1f11",
    nameEn: "Navy Panjabi",
    descriptionEn: "Cotton panjabi.",
    variants: [
      {
        sku: "PANJABI-NAVY-M",
        priceTaka: "2490",
        compareAtTaka: "2990",
        weightGrams: "400",
        status: "ACTIVE",
        optionKeys: [],
      },
    ],
    ...overrides,
  };
}

describe("taka and poisha", () => {
  it("converts a decimal taka input to integer poisha", () => {
    expect(toPoisha("1249.5")).toBe(124950);
    expect(toPoisha("100")).toBe(10000);
    expect(toPoisha(" 0.01 ")).toBe(1);
  });

  it("rejects anything that is not a two-decimal price", () => {
    expect(toPoisha("12.345")).toBeNull();
    expect(toPoisha("-5")).toBeNull();
    expect(toPoisha("abc")).toBeNull();
    expect(toPoisha("")).toBeNull();
  });

  it("formats poisha for the input without trailing zeros", () => {
    expect(toTakaInput(249000)).toBe("2490");
    expect(toTakaInput(124950)).toBe("1249.5");
    expect(toTakaInput(null)).toBe("");
  });
});

describe("buildProductPayload", () => {
  it("builds an English-only payload with poisha prices", () => {
    const result = buildProductPayload(state());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.payload.code).toBe("PANJABI-NAVY");
    expect(result.payload.translations).toHaveLength(1);
    expect(result.payload.translations[0]?.locale).toBe("en");
    expect(result.payload.variants[0]?.pricePoisha).toBe(249000);
    expect(result.payload.variants[0]?.compareAtPricePoisha).toBe(299000);
    expect(result.payload.variants[0]?.weightGrams).toBe(400);
    expect(result.payload.brandId).toBeNull();
  });

  it("adds the Bangla translation only when a Bangla name is filled in", () => {
    const withBn = buildProductPayload(state({ nameBn: "নেভি পাঞ্জাবি" }));
    expect(withBn.ok && withBn.payload.translations.map((entry) => entry.locale)).toEqual([
      "en",
      "bn",
    ]);

    const blankBn = buildProductPayload(state({ nameBn: "   " }));
    expect(blankBn.ok && blankBn.payload.translations).toHaveLength(1);
  });

  it("reports every missing requirement at once", () => {
    const result = buildProductPayload(
      state({
        code: "!",
        nameEn: "",
        categoryIds: [],
        primaryCategoryId: "",
        variants: [],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors)).toEqual(
      expect.arrayContaining(["code", "nameEn", "categoryIds", "primaryCategoryId", "variants"]),
    );
  });

  it("rejects a primary category that is not selected", () => {
    const result = buildProductPayload(
      state({ primaryCategoryId: "11111111-1111-4111-8111-111111111111" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.primaryCategoryId?.[0]).toContain("primary category");
  });

  it("rejects a duplicate SKU and a compare-at price that is not higher", () => {
    const result = buildProductPayload(
      state({
        variants: [
          {
            sku: "SKU-1",
            priceTaka: "500",
            compareAtTaka: "400",
            weightGrams: "",
            status: "ACTIVE",
            optionKeys: [],
          },
          {
            sku: "SKU-1",
            priceTaka: "600",
            compareAtTaka: "",
            weightGrams: "",
            status: "ACTIVE",
            optionKeys: [],
          },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors["variant-0"]?.join(" ")).toContain("higher than the price");
    expect(result.errors["variant-1"]?.join(" ")).toContain("used twice");
  });

  it("rejects a variant option that the product does not define", () => {
    const result = buildProductPayload(
      state({
        variants: [
          {
            sku: "SKU-2",
            priceTaka: "100",
            compareAtTaka: "",
            weightGrams: "",
            status: "ACTIVE",
            optionKeys: ["color:red"],
          },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors["variant-0"]?.join(" ")).toContain("color:red");
  });

  it("builds options and their translations with sort order", () => {
    const result = buildProductPayload(
      state({
        options: [
          {
            code: "size",
            nameEn: "Size",
            nameBn: "সাইজ",
            values: [{ code: "m", nameEn: "Medium", nameBn: "মাঝারি" }],
          },
        ],
        variants: [
          {
            sku: "SKU-3",
            priceTaka: "100",
            compareAtTaka: "",
            weightGrams: "",
            status: "ACTIVE",
            optionKeys: ["size:m"],
          },
        ],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const option = result.payload.options[0];
    expect(option?.code).toBe("size");
    expect(option?.values[0]?.translations.map((entry) => entry.locale)).toEqual(["en", "bn"]);
    expect(result.payload.variants[0]?.optionKeys).toEqual(["size:m"]);
  });
});

describe("productToFormState", () => {
  it("round-trips an editable product back into the form", () => {
    const form = productToFormState({
      code: "PANJABI-NAVY",
      brandId: null,
      translations: [
        {
          locale: "en",
          name: "Navy Panjabi",
          slug: "navy-panjabi",
          description: "Cotton.",
          metaTitle: "Navy Panjabi",
          metaDescription: "Cotton panjabi",
        },
      ],
      categories: [
        { categoryId: "c1", isPrimary: false },
        { categoryId: "c2", isPrimary: true },
      ],
      options: [
        {
          code: "size",
          translations: [{ locale: "en", name: "Size" }],
          values: [{ code: "m", translations: [{ locale: "en", name: "Medium" }] }],
        },
      ],
      variants: [
        {
          sku: "PANJABI-NAVY-M",
          pricePoisha: 249000,
          compareAtPricePoisha: null,
          weightGrams: 400,
          status: "ACTIVE",
          optionKeys: ["size:m"],
        },
      ],
    });

    expect(form.nameEn).toBe("Navy Panjabi");
    expect(form.metaTitleEn).toBe("Navy Panjabi");
    expect(form.categoryIds).toEqual(["c1", "c2"]);
    expect(form.primaryCategoryId).toBe("c2");
    expect(form.variants[0]?.priceTaka).toBe("2490");
    expect(form.variants[0]?.compareAtTaka).toBe("");
    expect(form.variants[0]?.weightGrams).toBe("400");
    expect(form.options[0]?.values[0]?.nameEn).toBe("Medium");
  });
});
