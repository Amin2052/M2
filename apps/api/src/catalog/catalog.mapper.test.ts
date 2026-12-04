import { describe, expect, it } from "vitest";

import {
  mediaUrl,
  toMediaAsset,
  toPrimaryCategory,
  toProductDetail,
  toProductSummary,
  type ProductRow,
} from "./catalog.mapper.js";

const media = {
  id: "m1",
  storageKey: "products/panjabi/front.jpg",
  mimeType: "image/jpeg",
  width: 1200,
  height: 1600,
  altEn: "Navy panjabi, front",
  altBn: null,
  position: 0,
};

function row(overrides: Partial<ProductRow> = {}): ProductRow {
  return {
    id: "p1",
    code: "PANJABI-NAVY",
    status: "PUBLISHED",
    updatedAt: new Date("2026-03-01T10:00:00Z"),
    translations: [
      {
        locale: "en",
        name: "Navy Panjabi",
        slug: "navy-panjabi",
        shortDescription: "Cotton panjabi",
        description: "Long description",
        metaTitle: "Navy Panjabi",
        metaDescription: "Cotton panjabi in navy",
      },
    ],
    brand: null,
    variants: [
      {
        id: "v1",
        sku: "PANJABI-NAVY-M",
        pricePoisha: 249000,
        compareAtPricePoisha: 299000,
        weightGrams: 400,
        status: "ACTIVE",
        position: 1,
        optionValues: [],
      },
      {
        id: "v2",
        sku: "PANJABI-NAVY-L",
        pricePoisha: 229000,
        compareAtPricePoisha: null,
        weightGrams: 410,
        status: "ACTIVE",
        position: 2,
        optionValues: [],
      },
      {
        id: "v3",
        sku: "PANJABI-NAVY-XL",
        pricePoisha: 100000,
        compareAtPricePoisha: null,
        weightGrams: null,
        status: "INACTIVE",
        position: 3,
        optionValues: [],
      },
    ],
    media: [media],
    categories: [
      {
        isPrimary: false,
        category: { translations: [{ locale: "en", name: "Sale", slug: "sale" }] },
      },
      {
        isPrimary: true,
        category: {
          translations: [
            { locale: "en", name: "Panjabi", slug: "panjabi" },
            { locale: "bn", name: "পাঞ্জাবি", slug: "পাঞ্জাবি" },
          ],
        },
      },
    ],
    ...overrides,
  };
}

describe("mediaUrl", () => {
  it("joins the configured base without doubling slashes", () => {
    expect(mediaUrl("products/a.jpg", "https://cdn.example.com/")).toBe(
      "https://cdn.example.com/products/a.jpg",
    );
    expect(mediaUrl("/products/a.jpg", "https://cdn.example.com")).toBe(
      "https://cdn.example.com/products/a.jpg",
    );
  });

  it("returns null when no media host is configured instead of inventing one", () => {
    expect(mediaUrl("products/a.jpg", null)).toBeNull();
  });
});

describe("toMediaAsset", () => {
  it("prefers the locale alt text and falls back to the other language", () => {
    expect(toMediaAsset(media, "en", null).alt).toBe("Navy panjabi, front");
    expect(toMediaAsset(media, "bn", null).alt).toBe("Navy panjabi, front");
  });
});

describe("toProductSummary", () => {
  it("uses the cheapest active variant and ignores inactive ones", () => {
    const summary = toProductSummary(row(), "en", null);
    expect(summary.priceFromPoisha).toBe(229000);
    expect(summary.compareAtPricePoisha).toBeNull();
    expect(summary.slug).toBe("navy-panjabi");
  });

  it("falls back to English copy for a Bangla request with no Bangla translation", () => {
    const summary = toProductSummary(row(), "bn", null);
    expect(summary.name).toBe("Navy Panjabi");
  });

  it("prefers the primary category", () => {
    expect(toPrimaryCategory(row(), "bn")).toEqual({ slug: "পাঞ্জাবি", name: "পাঞ্জাবি" });
  });

  it("returns null prices when no variant is active", () => {
    const summary = toProductSummary(
      row({ variants: row().variants.filter((variant) => variant.status === "INACTIVE") }),
      "en",
      null,
    );
    expect(summary.priceFromPoisha).toBeNull();
  });
});

describe("toProductDetail", () => {
  it("orders variants and media and resolves option labels", () => {
    const detail = toProductDetail(
      row({
        options: [
          {
            id: "o1",
            code: "size",
            sortOrder: 0,
            translations: [
              { locale: "en", name: "Size" },
              { locale: "bn", name: "সাইজ" },
            ],
            values: [
              {
                id: "ov1",
                code: "m",
                sortOrder: 1,
                translations: [
                  { locale: "en", name: "Medium" },
                  { locale: "bn", name: "মাঝারি" },
                ],
              },
              {
                id: "ov2",
                code: "l",
                sortOrder: 0,
                translations: [{ locale: "en", name: "Large" }],
              },
            ],
          },
        ],
        media: [
          { ...media, id: "m2", storageKey: "products/panjabi/back.jpg", position: 2 },
          media,
        ],
      }),
      "bn",
      "https://cdn.example.com",
    );

    expect(detail.variants.map((variant) => variant.id)).toEqual(["v1", "v2", "v3"]);
    expect(detail.media.map((asset) => asset.id)).toEqual(["m1", "m2"]);
    expect(detail.media[0]?.url).toBe("https://cdn.example.com/products/panjabi/front.jpg");
    expect(detail.options[0]?.name).toBe("সাইজ");
    expect(detail.options[0]?.values.map((value) => value.name)).toEqual(["Large", "মাঝারি"]);
    expect(detail.description).toBe("Long description");
  });
});
