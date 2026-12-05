import { z } from "zod";

/** Reviewing a queued change. Approving may be silent; rejecting must say why. */
export const changeRequestApproveSchema = z.object({
  note: z.string().trim().max(500).optional(),
});
export type ChangeRequestApproveInput = z.infer<typeof changeRequestApproveSchema>;

export const changeRequestRejectSchema = z.object({
  note: z.string().trim().min(3, "Say what needs changing").max(500),
});
export type ChangeRequestRejectInput = z.infer<typeof changeRequestRejectSchema>;

export const changeRequestListQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().trim().max(300).optional(),
});
export type ChangeRequestListQuery = z.infer<typeof changeRequestListQuerySchema>;
