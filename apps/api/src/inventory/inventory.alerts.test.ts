import { describe, expect, it } from "vitest";

import { crossedLowStock, restockResolved } from "./inventory.alerts.js";

describe("crossedLowStock", () => {
  it("fires when a sale takes stock from in-stock to low", () => {
    expect(
      crossedLowStock({
        before: { onHand: 20, reserved: 0 },
        after: { onHand: 12, reserved: 5 },
        threshold: 10,
      }),
    ).toBe(true);
  });

  it("does not fire when stock was already low", () => {
    expect(
      crossedLowStock({
        before: { onHand: 12, reserved: 5 },
        after: { onHand: 11, reserved: 5 },
        threshold: 10,
      }),
    ).toBe(false);
  });

  it("does not fire on a restock", () => {
    expect(
      crossedLowStock({
        before: { onHand: 3, reserved: 0 },
        after: { onHand: 30, reserved: 0 },
        threshold: 5,
      }),
    ).toBe(false);
  });

  it("fires when a reservation consumes the last sellable unit", () => {
    expect(
      crossedLowStock({
        before: { onHand: 10, reserved: 4 },
        after: { onHand: 10, reserved: 10 },
        threshold: 0,
      }),
    ).toBe(true);
  });
});

describe("restockResolved", () => {
  it("fires when an adjustment makes an out-of-stock variant sellable", () => {
    expect(
      restockResolved({
        before: { onHand: 0, reserved: 0 },
        after: { onHand: 40, reserved: 0 },
        threshold: 5,
      }),
    ).toBe(true);
  });

  it("does not fire while stock is still fully reserved", () => {
    expect(
      restockResolved({
        before: { onHand: 0, reserved: 0 },
        after: { onHand: 5, reserved: 5 },
        threshold: 5,
      }),
    ).toBe(false);
  });

  it("does not fire when stock was already available", () => {
    expect(
      restockResolved({
        before: { onHand: 9, reserved: 0 },
        after: { onHand: 15, reserved: 0 },
        threshold: 5,
      }),
    ).toBe(false);
  });
});
