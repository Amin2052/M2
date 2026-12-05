import { describe, expect, it } from "vitest";

import { planVariantReconciliation } from "./catalog.domain.js";

describe("planVariantReconciliation", () => {
  it("matches variants by SKU, so a price edit keeps the row and its stock", () => {
    const plan = planVariantReconciliation(
      [{ sku: "PANJABI-M", onHand: 7, reserved: 2 }],
      ["PANJABI-M"],
    );
    expect(plan).toEqual({ create: [], update: ["PANJABI-M"], remove: [], blocked: [] });
  });

  it("is case-insensitive about SKUs", () => {
    const plan = planVariantReconciliation(
      [{ sku: "PANJABI-M", onHand: 0, reserved: 0 }],
      ["panjabi-m"],
    );
    expect(plan.update).toEqual(["PANJABI-M"]);
  });

  it("creates a new SKU and removes an unused one", () => {
    const plan = planVariantReconciliation(
      [{ sku: "OLD-SKU", onHand: 0, reserved: 0 }],
      ["NEW-SKU"],
    );
    expect(plan.create).toEqual(["NEW-SKU"]);
    expect(plan.remove).toEqual(["OLD-SKU"]);
    expect(plan.blocked).toEqual([]);
  });

  it("blocks removing a variant that still has stock on hand", () => {
    const plan = planVariantReconciliation([{ sku: "PANJABI-L", onHand: 3, reserved: 0 }], []);
    expect(plan.blocked).toEqual(["PANJABI-L"]);
    expect(plan.remove).toEqual([]);
  });

  it("blocks removing a variant whose stock is entirely reserved", () => {
    const plan = planVariantReconciliation([{ sku: "PANJABI-XL", onHand: 2, reserved: 2 }], []);
    expect(plan.blocked).toEqual(["PANJABI-XL"]);
  });

  it("keeps variants that are simply not mentioned", () => {
    const plan = planVariantReconciliation([{ sku: "A-1", onHand: 0, reserved: 0 }], ["A-1"]);
    expect(plan.blocked).toEqual([]);
    expect(plan.remove).toEqual([]);
  });
});
