import { describe, expect, it } from "vitest";

import {
  reservationReleaseSchema,
  stockAdjustSchema,
  stockBulkSchema,
  stockListQuerySchema,
  stockMovementQuerySchema,
} from "./inventory.js";

describe("stock adjustments", () => {
  it("accepts a signed delta with a reason", () => {
    expect(stockAdjustSchema.parse({ delta: "-3", reason: "Damaged in transit" })).toEqual({
      delta: -3,
      reason: "Damaged in transit",
    });
  });

  it("refuses a zero quantity and a missing reason", () => {
    expect(stockAdjustSchema.safeParse({ delta: 0, reason: "Recount" }).success).toBe(false);
    expect(stockAdjustSchema.safeParse({ delta: 5, reason: "  " }).success).toBe(false);
  });

  it("keeps the reference optional", () => {
    expect(stockAdjustSchema.parse({ delta: 5, reason: "Supplier delivery" }).reference).toBe(
      undefined,
    );
  });
});

describe("stock list query", () => {
  it("defaults the locale and page size", () => {
    expect(stockListQuerySchema.parse({})).toEqual({ locale: "en", limit: 24 });
  });

  it("only accepts the documented low-stock flags", () => {
    expect(stockListQuerySchema.parse({ lowStockOnly: "true" }).lowStockOnly).toBe("true");
    expect(stockListQuerySchema.safeParse({ lowStockOnly: "yes" }).success).toBe(false);
  });
});

describe("movements and bulk", () => {
  it("requires a uuid when filtering by variant", () => {
    expect(stockMovementQuerySchema.safeParse({ variantId: "nope" }).success).toBe(false);
  });

  it("bounds the CSV upload", () => {
    expect(stockBulkSchema.safeParse({ csv: "" }).success).toBe(false);
    expect(stockBulkSchema.safeParse({ csv: "SKU,1" }).success).toBe(true);
  });

  it("makes the release note optional", () => {
    expect(reservationReleaseSchema.parse({})).toEqual({});
  });
});
