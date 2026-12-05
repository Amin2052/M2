import { describe, expect, it } from "vitest";

import {
  approvalRequirement,
  describeChange,
  reviewProblem,
  significantEditFields,
  SIGNIFICANT_EDIT_FIELDS,
} from "./product-approval.domain.js";

const translation = {
  locale: "en" as const,
  name: "Navy Panjabi",
};

describe("significantEditFields", () => {
  it("returns every significant field the update touches", () => {
    expect(
      significantEditFields({
        translations: [translation],
        variants: [{ sku: "A-1", pricePoisha: 100, status: "ACTIVE", optionKeys: [] }],
      }),
    ).toEqual(["translations", "variants"]);
  });

  it("ignores an absent field but not an explicit null", () => {
    expect(significantEditFields({ brandId: null })).toEqual(["brandId"]);
    expect(significantEditFields({})).toEqual([]);
  });

  it("classifies every update field, so a new one cannot skip review silently", () => {
    // `productUpdateSchema` currently exposes exactly these keys.
    const keys = [
      "brandId",
      "categoryIds",
      "primaryCategoryId",
      "translations",
      "options",
      "variants",
    ];
    expect([...SIGNIFICANT_EDIT_FIELDS].sort()).toEqual(keys.sort());
  });
});

describe("describeChange", () => {
  it("lists the affected customer-facing areas", () => {
    expect(describeChange(["translations", "variants"])).toBe(
      "Changes text and SEO, variants and prices",
    );
  });

  it("says so when nothing significant changed", () => {
    expect(describeChange([])).toBe("No customer-facing change");
  });
});

describe("approvalRequirement", () => {
  it("queues an edit to a published product", () => {
    expect(approvalRequirement("PUBLISHED", { translations: [translation] })).toEqual({
      required: true,
      fields: ["translations"],
    });
  });

  it("applies a draft edit straight away", () => {
    expect(approvalRequirement("DRAFT", { translations: [translation] })).toEqual({
      required: false,
      fields: [],
    });
  });

  it("does not queue an empty update", () => {
    expect(approvalRequirement("PUBLISHED", {}).required).toBe(false);
  });

  it("applies an in-review edit without approval", () => {
    expect(approvalRequirement("IN_REVIEW", { variants: [] }).required).toBe(false);
  });
});

describe("reviewProblem", () => {
  it("allows a pending request", () => {
    expect(reviewProblem("PENDING")).toBeNull();
  });

  it("refuses a request that was already reviewed", () => {
    expect(reviewProblem("APPROVED")).toContain("already approved");
    expect(reviewProblem("REJECTED")).toContain("already rejected");
  });
});
