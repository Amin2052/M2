import { describe, expect, it } from "vitest";

import {
  available,
  movementDirectionProblem,
  parseStockCsv,
  planAdjustment,
  planConsumption,
  planRelease,
  planReservation,
  planSetOnHand,
  reconciliationProblems,
  stockStatus,
} from "./inventory.domain.js";

const level = (onHand: number, reserved = 0) => ({ onHand, reserved });

describe("availability", () => {
  it("subtracts reservations from on-hand", () => {
    expect(available(level(10, 3))).toBe(7);
  });

  it("reports availability bands against the per-variant threshold", () => {
    expect(stockStatus(level(0), 5)).toBe("OUT_OF_STOCK");
    expect(stockStatus(level(4, 4), 5)).toBe("OUT_OF_STOCK");
    expect(stockStatus(level(7, 4), 5)).toBe("LOW_STOCK");
    expect(stockStatus(level(30, 4), 5)).toBe("IN_STOCK");
  });
});

describe("reservation", () => {
  it("reserves without touching on-hand", () => {
    const plan = planReservation(level(10), 4);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 10, reserved: 4 });
  });

  it("treats zero and fractional quantities as invalid", () => {
    for (const quantity of [0, -1, 1.5]) {
      const plan = planReservation(level(10), quantity);
      expect(plan.ok).toBe(false);
      if (!plan.ok) expect(plan.problem.code).toBe("INVALID_QUANTITY");
    }
  });

  it("refuses to reserve more than is available", () => {
    const plan = planReservation(level(10, 8), 3);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problem.message).toContain("Only 2");
  });

  it("allows a reservation that exactly consumes availability", () => {
    const plan = planReservation(level(10, 6), 4);
    expect(plan.ok).toBe(true);
  });
});

describe("release and consumption", () => {
  it("releases the reserved quantity and leaves on-hand alone", () => {
    const plan = planRelease(level(10, 4), 4);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 10, reserved: 0 });
  });

  it("refuses to release more than is reserved", () => {
    const plan = planRelease(level(10, 2), 3);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problem.code).toBe("RESERVATION_MISMATCH");
  });

  it("deducts both counters when goods ship", () => {
    const plan = planConsumption(level(10, 6), 2);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 8, reserved: 4 });
  });

  it("refuses to ship stock that is not reserved", () => {
    const plan = planConsumption(level(10, 1), 2);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problem.code).toBe("RESERVATION_MISMATCH");
  });
});

describe("adjustment", () => {
  it("applies a positive delta", () => {
    const plan = planAdjustment(level(5, 2), 3);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 8, reserved: 2 });
  });

  it("refuses a delta that crosses zero", () => {
    const plan = planAdjustment(level(2), -3);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problem.code).toBe("NEGATIVE_STOCK");
  });

  it("refuses a reduction below the reserved quantity", () => {
    const plan = planAdjustment(level(10, 7), -4);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problem.code).toBe("BELOW_RESERVED");
  });

  it("allows a reduction down to exactly the reserved quantity", () => {
    const plan = planAdjustment(level(10, 7), -3);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 7, reserved: 7 });
  });

  it("rejects a zero delta", () => {
    const plan = planAdjustment(level(10), 0);
    expect(plan.ok).toBe(false);
  });
});

describe("absolute on-hand set", () => {
  it("sets the target when it does not cross the reservation", () => {
    const plan = planSetOnHand(level(4, 2), 9);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.next).toEqual({ onHand: 9, reserved: 2 });
  });

  it("refuses a target below the reservation or below zero", () => {
    expect(planSetOnHand(level(9, 5), 4).ok).toBe(false);
    expect(planSetOnHand(level(9), -1).ok).toBe(false);
  });
});

describe("movement direction", () => {
  it("accepts the sign each type requires", () => {
    expect(movementDirectionProblem("SALE", -2)).toBeNull();
    expect(movementDirectionProblem("RETURN_RESTOCK", 2)).toBeNull();
    expect(movementDirectionProblem("CANCEL_RESTOCK", 1)).toBeNull();
    expect(movementDirectionProblem("INITIAL_IMPORT", 5)).toBeNull();
    expect(movementDirectionProblem("ADMIN_ADJUSTMENT", -3)).toBeNull();
  });

  it("rejects a wrong sign, a zero and an unknown type", () => {
    expect(movementDirectionProblem("SALE", 2)).toContain("sale");
    expect(movementDirectionProblem("RETURN_RESTOCK", -1)).toContain("restock");
    expect(movementDirectionProblem("ADMIN_ADJUSTMENT", 0)).toContain("change");
    expect(movementDirectionProblem("MYSTERY", 1)).toContain("Unknown");
  });
});

describe("CSV parsing", () => {
  it("reads a header, ignores blank lines and strips quotes", () => {
    const result = parseStockCsv('\uFEFFsku,quantity\n"BD-1", 12\r\n\nBD-2,0\n');
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { line: 2, sku: "BD-1", quantity: 12 },
      { line: 4, sku: "BD-2", quantity: 0 },
    ]);
  });

  it("accepts a file without a header", () => {
    const result = parseStockCsv("BD-1,4");
    expect(result.rows).toEqual([{ line: 1, sku: "BD-1", quantity: 4 }]);
  });

  it("reports a bad quantity, a bad shape and a duplicate instead of guessing", () => {
    const result = parseStockCsv("BD-1,-2\nBD-2\nBD-3,4\nbd-3,5");
    expect(result.rows.map((row) => row.sku)).toEqual(["BD-3"]);
    expect(result.errors.map((error) => error.line)).toEqual([1, 2, 4]);
    expect(result.errors[2]?.message).toContain("more than once");
  });

  it("caps the number of rows", () => {
    const result = parseStockCsv("A,1\nB,2\nC,3", 2);
    expect(result.rows).toHaveLength(2);
    expect(result.errors[0]?.message).toContain("At most 2 rows");
  });

  it("refuses an over-long SKU", () => {
    const result = parseStockCsv(`${"x".repeat(81)},1`);
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0]?.message).toContain("80 characters");
  });
});

describe("reconciliation", () => {
  const base = {
    variantId: "v1",
    onHand: 10,
    reserved: 3,
    movementTotal: 10,
    activeReserved: 3,
  };

  it("is silent when both ledgers agree", () => {
    expect(reconciliationProblems(base)).toEqual([]);
  });

  it("reports a movement mismatch", () => {
    const problems = reconciliationProblems({ ...base, movementTotal: 9 });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("on_hand");
  });

  it("reports a reservation mismatch", () => {
    const problems = reconciliationProblems({ ...base, activeReserved: 1 });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("active reservations");
  });
});
