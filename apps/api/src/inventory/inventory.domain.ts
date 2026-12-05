/**
 * Inventory rules that do not need a database.
 *
 * One stock pool per variant (`WORKPLAN.md` §3): `available = on_hand - reserved`.
 * Overselling must be impossible, so every mutation here is expressed as a plan
 * that refuses an illegal transition rather than clamping it, and the service
 * applies the same condition in a single `UPDATE ... WHERE` so two concurrent
 * callers cannot both succeed.
 */

export interface StockSnapshot {
  onHand: number;
  reserved: number;
}

export interface InventoryProblem {
  code: string;
  message: string;
}

export type Plan = { ok: true; next: StockSnapshot } | { ok: false; problem: InventoryProblem };

export type StockStatus = "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";

/** Sellable quantity. Never negative in a valid row, but callers still get a number. */
export function available(level: StockSnapshot): number {
  return level.onHand - level.reserved;
}

export function stockStatus(level: StockSnapshot, lowStockThreshold: number): StockStatus {
  const sellable = available(level);
  if (sellable <= 0) return "OUT_OF_STOCK";
  if (sellable <= lowStockThreshold) return "LOW_STOCK";
  return "IN_STOCK";
}

function invalidQuantity(quantity: number): Plan {
  return {
    ok: false,
    problem: {
      code: "INVALID_QUANTITY",
      message: `Quantity must be a positive whole number, received ${quantity}.`,
    },
  };
}

function insufficient(message: string, code = "INSUFFICIENT_STOCK"): Plan {
  return { ok: false, problem: { code, message } };
}

/** Reserving only moves `reserved`; `on_hand` changes when the goods ship. */
export function planReservation(level: StockSnapshot, quantity: number): Plan {
  if (!Number.isInteger(quantity) || quantity <= 0) return invalidQuantity(quantity);
  if (available(level) < quantity) {
    return insufficient(
      `Only ${Math.max(available(level), 0)} of this variant can be reserved, ${quantity} requested.`,
    );
  }
  return { ok: true, next: { onHand: level.onHand, reserved: level.reserved + quantity } };
}

/** Cancelled, failed or expired orders give the reserved quantity back. */
export function planRelease(level: StockSnapshot, quantity: number): Plan {
  if (!Number.isInteger(quantity) || quantity <= 0) return invalidQuantity(quantity);
  if (level.reserved < quantity) {
    return insufficient(
      `Cannot release ${quantity}: only ${level.reserved} is reserved.`,
      "RESERVATION_MISMATCH",
    );
  }
  return { ok: true, next: { onHand: level.onHand, reserved: level.reserved - quantity } };
}

/**
 * Shipping deducts both counters in the same statement: the stock leaves the
 * shelf and the reservation stops being a claim on it.
 */
export function planConsumption(level: StockSnapshot, quantity: number): Plan {
  if (!Number.isInteger(quantity) || quantity <= 0) return invalidQuantity(quantity);
  if (level.reserved < quantity) {
    return insufficient(
      `Cannot ship ${quantity}: only ${level.reserved} is reserved.`,
      "RESERVATION_MISMATCH",
    );
  }
  if (level.onHand < quantity) {
    return insufficient(
      `Cannot ship ${quantity}: only ${level.onHand} is on hand.`,
      "INSUFFICIENT_STOCK",
    );
  }
  return {
    ok: true,
    next: { onHand: level.onHand - quantity, reserved: level.reserved - quantity },
  };
}

/**
 * An adjustment may never push `on_hand` below what is already promised to
 * customers — that row would break `reserved <= on_hand` and, worse, sell stock
 * that is already committed.
 */
export function planAdjustment(level: StockSnapshot, delta: number): Plan {
  if (!Number.isInteger(delta) || delta === 0) {
    return {
      ok: false,
      problem: {
        code: "INVALID_QUANTITY",
        message: "An adjustment needs a non-zero whole delta.",
      },
    };
  }
  const onHand = level.onHand + delta;
  if (onHand < 0) {
    return insufficient(
      `Cannot remove ${Math.abs(delta)}: only ${level.onHand} is on hand.`,
      "NEGATIVE_STOCK",
    );
  }
  if (onHand < level.reserved) {
    return insufficient(
      `Cannot reduce to ${onHand}: ${level.reserved} is reserved for open orders.`,
      "BELOW_RESERVED",
    );
  }
  return { ok: true, next: { onHand, reserved: level.reserved } };
}

/** CSV import sets an absolute `on_hand`, so the same floor applies. */
export function planSetOnHand(level: StockSnapshot, target: number): Plan {
  if (!Number.isInteger(target) || target < 0) {
    return {
      ok: false,
      problem: { code: "INVALID_QUANTITY", message: "On-hand quantity must be zero or more." },
    };
  }
  if (target < level.reserved) {
    return insufficient(
      `Cannot set ${target}: ${level.reserved} is reserved for open orders.`,
      "BELOW_RESERVED",
    );
  }
  return { ok: true, next: { onHand: target, reserved: level.reserved } };
}

/** Movement types carry a direction; a `SALE` with a positive delta is a bug. */
export function movementDirectionProblem(type: string, delta: number): string | null {
  if (!Number.isInteger(delta) || delta === 0) return "A stock movement must change the quantity.";
  switch (type) {
    case "SALE":
      return delta < 0 ? null : "A sale must reduce stock.";
    case "RETURN_RESTOCK":
    case "CANCEL_RESTOCK":
      return delta > 0 ? null : "A restock must increase stock.";
    case "INITIAL_IMPORT":
      return delta > 0 ? null : "An initial import must increase stock.";
    case "ADMIN_ADJUSTMENT":
      return null;
    default:
      return `Unknown movement type ${type}.`;
  }
}

export type StockMovementType =
  "ADMIN_ADJUSTMENT" | "SALE" | "RETURN_RESTOCK" | "CANCEL_RESTOCK" | "INITIAL_IMPORT";

/** The movement row's `type` for a non-sale change. */
export function adjustmentMovementType(delta: number): StockMovementType {
  return delta > 0 ? "INITIAL_IMPORT" : "ADMIN_ADJUSTMENT";
}

export interface CsvRow {
  line: number;
  sku: string;
  quantity: number;
}

export interface CsvError {
  line: number;
  message: string;
}

export interface StockCsvResult {
  rows: CsvRow[];
  errors: CsvError[];
}

/**
 * `sku,quantity` per line, with an optional header and either line ending.
 *
 * Parsed here rather than in the controller so the rules — a whole non-negative
 * quantity, a plausible SKU, no duplicate rows in one file — are testable, and
 * because a spreadsheet export is exactly the input that must not be trusted.
 */
export function parseStockCsv(text: string, maxRows = 1000): StockCsvResult {
  const rows: CsvRow[] = [];
  const errors: CsvError[] = [];
  const seen = new Set<string>();

  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);

  for (const [index, raw] of lines.entries()) {
    const line = index + 1;
    const trimmed = raw.trim();
    if (trimmed === "") continue;

    const cells = trimmed.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));
    if (cells.length !== 2) {
      errors.push({ line, message: "Each line needs exactly two columns: sku,quantity." });
      continue;
    }

    const [sku = "", quantityCell = ""] = cells;
    if (index === 0 && sku.toLowerCase() === "sku") continue;

    if (rows.length >= maxRows) {
      errors.push({ line, message: `At most ${maxRows} rows may be imported at once.` });
      break;
    }
    if (sku === "" || sku.length > 80) {
      errors.push({ line, message: "SKU must be between 1 and 80 characters." });
      continue;
    }
    if (!/^\d+$/.test(quantityCell)) {
      errors.push({ line, message: `"${quantityCell}" is not a whole non-negative quantity.` });
      continue;
    }
    const quantity = Number(quantityCell);
    if (!Number.isSafeInteger(quantity) || quantity > 1_000_000) {
      errors.push({ line, message: "Quantity must be between 0 and 1,000,000." });
      continue;
    }
    const key = sku.toLowerCase();
    if (seen.has(key)) {
      errors.push({ line, message: `SKU ${sku} appears more than once.` });
      continue;
    }
    seen.add(key);
    rows.push({ line, sku, quantity });
  }

  return { rows, errors };
}

export interface ReconcileInput {
  variantId: string;
  onHand: number;
  reserved: number;
  /** Sum of every `quantity_delta` ever written for this variant. */
  movementTotal: number;
  /** Sum of the quantities of this variant's `ACTIVE` reservations. */
  activeReserved: number;
}

/**
 * The nightly check: the stored balance must equal the movement ledger, and the
 * stored reservation counter must equal the live reservations. Either mismatch
 * means something wrote stock outside the service.
 */
export function reconciliationProblems(input: ReconcileInput): string[] {
  const problems: string[] = [];
  if (input.onHand !== input.movementTotal) {
    problems.push(
      `${input.variantId}: on_hand is ${input.onHand} but movements add up to ${input.movementTotal}.`,
    );
  }
  if (input.reserved !== input.activeReserved) {
    problems.push(
      `${input.variantId}: reserved is ${input.reserved} but active reservations add up to ${input.activeReserved}.`,
    );
  }
  return problems;
}
