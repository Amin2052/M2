import { z } from "zod";

/**
 * Inventory input schemas. `delta` is signed because one endpoint covers both
 * "received 20 more" and "wrote off 2 damaged"; the service refuses anything
 * that would push on-hand below the reserved quantity.
 */
export const stockAdjustSchema = z.object({
  delta: z.coerce
    .number()
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((value) => value !== 0, "An adjustment needs a non-zero quantity"),
  reason: z.string().trim().min(3).max(500),
  reference: z.string().trim().max(120).optional(),
});
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;

/** The CSV is parsed by `parseStockCsv`; this only bounds the upload size. */
export const stockBulkSchema = z.object({
  csv: z.string().min(1).max(200_000),
});
export type StockBulkInput = z.infer<typeof stockBulkSchema>;

export const stockListQuerySchema = z.object({
  locale: z.enum(["en", "bn"]).default("en"),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  cursor: z.string().trim().max(300).optional(),
  q: z.string().trim().max(120).optional(),
  lowStockOnly: z.enum(["true", "false"]).optional(),
});
export type StockListQuery = z.infer<typeof stockListQuerySchema>;

export const stockMovementQuerySchema = z.object({
  variantId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().trim().max(300).optional(),
});
export type StockMovementQuery = z.infer<typeof stockMovementQuerySchema>;

export const reservationReleaseSchema = z.object({
  note: z.string().trim().max(300).optional(),
});
export type ReservationReleaseInput = z.infer<typeof reservationReleaseSchema>;
