/**
 * Which edits to a published product need a publisher's approval.
 *
 * The rule is deliberately blunt: every field a customer can see — text, price,
 * variants, options, categories, brand — is significant. There is no "cosmetic"
 * edit today, so any save on a `PUBLISHED` product is queued instead of applied.
 * Keeping the list in one place means a new field has to be classified before it
 * can bypass review.
 */

import type { CatalogStatus } from "@bd/contracts";
import type { ProductUpdateInput } from "@bd/validation";

export const SIGNIFICANT_EDIT_FIELDS = [
  "translations",
  "variants",
  "options",
  "categoryIds",
  "primaryCategoryId",
  "brandId",
] as const;

export type SignificantEditField = (typeof SIGNIFICANT_EDIT_FIELDS)[number];

const FIELD_LABELS: Record<SignificantEditField, string> = {
  translations: "text and SEO",
  variants: "variants and prices",
  options: "options",
  categoryIds: "categories",
  primaryCategoryId: "primary category",
  brandId: "brand",
};

/** The significant fields present in a partial update, in a stable order. */
export function significantEditFields(input: Partial<ProductUpdateInput>): SignificantEditField[] {
  return SIGNIFICANT_EDIT_FIELDS.filter((field) => input[field] !== undefined);
}

/** Human-readable summary stored on the request and shown in the queue. */
export function describeChange(fields: readonly SignificantEditField[]): string {
  if (fields.length === 0) return "No customer-facing change";
  return `Changes ${fields.map((field) => FIELD_LABELS[field]).join(", ")}`;
}

export interface ApprovalRequirement {
  required: boolean;
  fields: SignificantEditField[];
}

/**
 * A draft is edited in place: nobody can see it yet, so review would be theatre.
 * A published product keeps its live rows until a publisher approves the change.
 */
export function approvalRequirement(
  status: CatalogStatus,
  input: Partial<ProductUpdateInput>,
): ApprovalRequirement {
  if (status !== "PUBLISHED") return { required: false, fields: [] };
  const fields = significantEditFields(input);
  return { required: fields.length > 0, fields };
}

/** Only a `PENDING` request may be approved or rejected, exactly once. */
export function reviewProblem(status: string): string | null {
  if (status === "PENDING") return null;
  return `This change was already ${status.toLowerCase()} and cannot be reviewed again.`;
}
