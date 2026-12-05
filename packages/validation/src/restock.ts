import { z } from "zod";

/** Declared locally: importing `index.ts` from here would be a cycle (ESM TDZ). */
const restockLocaleSchema = z.enum(["en", "bn"]);

/**
 * A restock request needs one reachable address and nothing else. The address is
 * lower-cased so `A@x.com` and `a@x.com` are one subscription, and the length cap
 * matches the `citext` column.
 */
export const restockSubscriptionSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(254).email("Enter a valid email address"),
  locale: restockLocaleSchema.default("en"),
});
export type RestockSubscriptionInput = z.infer<typeof restockSubscriptionSchema>;

export const restockListQuerySchema = z.object({
  variantId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type RestockListQuery = z.infer<typeof restockListQuerySchema>;
