import { describe, expect, it } from "vitest";

import {
  allowedTransitions,
  buildCategoryTree,
  canTransition,
  parseOptionKey,
  publishBlockers,
  slugify,
  uniqueSlug,
  unknownOptionKeys,
} from "./catalog.domain.js";

describe("slugify", () => {
  it("lowercases and hyphenates English text", () => {
    expect(slugify("  Cotton Panjabi — Navy Blue  ")).toBe("cotton-panjabi-navy-blue");
  });

  it("keeps Bangla letters in Bangla", () => {
    expect(slugify("পুরুষদের শার্ট")).toBe("পুরুষদের-শার্ট");
  });

  it("collapses repeated separators and strips edges", () => {
    expect(slugify("--A /// B__C--")).toBe("a-b-c");
  });

  it("falls back to a usable token for text with no letters or digits", () => {
    expect(slugify("!!!")).toBe("item");
    expect(slugify("   ")).toBe("item");
  });

  it("truncates on a boundary without leaving a trailing hyphen", () => {
    const slug = slugify("a".repeat(30) + " bbbbb", 10);
    expect(slug).toBe("aaaaaaaaaa");
    expect(slug.length).toBeLessThanOrEqual(10);
  });
});

describe("uniqueSlug", () => {
  it("returns the base when free", () => {
    expect(uniqueSlug("shirt", new Set())).toBe("shirt");
  });

  it("appends the first free numeric suffix", () => {
    expect(uniqueSlug("shirt", new Set(["shirt", "shirt-2"]))).toBe("shirt-3");
  });
});

describe("publishing transitions", () => {
  it("only allows the review path in", () => {
    expect(allowedTransitions("DRAFT")).toEqual(["IN_REVIEW", "ARCHIVED"]);
    expect(canTransition("DRAFT", "PUBLISHED")).toBe(false);
    expect(canTransition("DRAFT", "IN_REVIEW")).toBe(true);
  });

  it("allows review to publish or return to draft", () => {
    expect(canTransition("IN_REVIEW", "PUBLISHED")).toBe(true);
    expect(canTransition("IN_REVIEW", "DRAFT")).toBe(true);
  });

  it("allows a published record to be unpublished or archived, never straight back to review", () => {
    expect(canTransition("PUBLISHED", "DRAFT")).toBe(true);
    expect(canTransition("PUBLISHED", "ARCHIVED")).toBe(true);
    expect(canTransition("PUBLISHED", "IN_REVIEW")).toBe(false);
  });

  it("rejects a same-state step so every status change is a real event", () => {
    expect(canTransition("PUBLISHED", "PUBLISHED")).toBe(false);
  });

  it("lets an archived record return to draft only", () => {
    expect(allowedTransitions("ARCHIVED")).toEqual(["DRAFT"]);
  });
});

describe("publishBlockers", () => {
  const translation = { locale: "en" as const, name: "Panjabi", slug: "panjabi" };

  it("passes a complete product", () => {
    expect(
      publishBlockers({
        translations: [translation],
        variants: [
          { sku: "P-1", status: "ACTIVE", pricePoisha: 249000, compareAtPricePoisha: null },
        ],
      }),
    ).toEqual([]);
  });

  it("requires an active variant", () => {
    const blockers = publishBlockers({
      translations: [translation],
      variants: [
        { sku: "P-1", status: "INACTIVE", pricePoisha: 249000, compareAtPricePoisha: null },
      ],
    });
    expect(blockers.join(" ")).toContain("active variant");
  });

  it("rejects a non-positive price and a compare-at price that is not higher", () => {
    const blockers = publishBlockers({
      translations: [translation],
      variants: [
        { sku: "A", status: "ACTIVE", pricePoisha: 0, compareAtPricePoisha: null },
        { sku: "B", status: "ACTIVE", pricePoisha: 500, compareAtPricePoisha: 500 },
      ],
    });
    expect(blockers.some((reason) => reason.startsWith("A:"))).toBe(true);
    expect(blockers.some((reason) => reason.startsWith("B:"))).toBe(true);
  });

  it("rejects a product with no translation", () => {
    const blockers = publishBlockers({
      translations: [],
      variants: [{ sku: "P-1", status: "ACTIVE", pricePoisha: 100, compareAtPricePoisha: null }],
    });
    expect(blockers).toContain("Add an English name before publishing.");
  });
});

describe("option keys", () => {
  it("parses a well-formed key and rejects malformed ones", () => {
    expect(parseOptionKey("color:navy")).toEqual({ optionCode: "color", valueCode: "navy" });
    expect(parseOptionKey("color")).toBeNull();
    expect(parseOptionKey(":navy")).toBeNull();
    expect(parseOptionKey("color:")).toBeNull();
  });

  it("reports unknown keys and two values for the same option", () => {
    const problems = unknownOptionKeys(
      [{ code: "color", values: [{ code: "navy" }, { code: "black" }] }],
      [
        { sku: "A", optionKeys: ["color:navy"] },
        { sku: "B", optionKeys: ["color:red"] },
        { sku: "C", optionKeys: ["color:navy", "color:black"] },
      ],
    );
    expect(problems).toEqual(["B: unknown option color:red", "C: two values for color"]);
  });
});

describe("buildCategoryTree", () => {
  const categories = [
    {
      id: "men",
      parentId: null,
      sortOrder: 1,
      translations: [
        { locale: "en" as const, name: "Men", slug: "men" },
        { locale: "bn" as const, name: "পুরুষ", slug: "পুরুষ" },
      ],
    },
    {
      id: "shirts",
      parentId: "men",
      sortOrder: 2,
      translations: [{ locale: "en" as const, name: "Shirts", slug: "shirts" }],
    },
    {
      id: "kids",
      parentId: null,
      sortOrder: 0,
      translations: [{ locale: "en" as const, name: "Kids", slug: "kids" }],
    },
    {
      id: "orphan",
      parentId: "archived-parent",
      sortOrder: 3,
      translations: [{ locale: "en" as const, name: "Orphan", slug: "orphan" }],
    },
  ];

  it("sorts roots and children and keeps the requested locale", () => {
    const tree = buildCategoryTree(categories, "bn");
    expect(tree.map((node) => node.name)).toEqual(["Kids", "পুরুষ", "Orphan"]);
    const men = tree.find((node) => node.node.id === "men");
    expect(men?.name).toBe("পুরুষ");
    expect(men?.children[0]?.name).toBe("Shirts");
  });

  it("promotes a node whose parent is not in the tree instead of dropping it", () => {
    const tree = buildCategoryTree(categories, "en");
    expect(tree.some((node) => node.node.id === "orphan")).toBe(true);
  });

  it("drops a node with no translation at all", () => {
    const tree = buildCategoryTree(
      [{ id: "bare", parentId: null, sortOrder: 0, translations: [] }],
      "en",
    );
    expect(tree).toEqual([]);
  });
});
