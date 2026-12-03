import { HttpException, HttpStatus } from "@nestjs/common";
import type { ZodType } from "zod";

/**
 * One validation failure shape for every endpoint: 400 with `VALIDATION_FAILED`
 * and per-field messages, which the global exception filter passes through as the
 * documented `ApiErrorBody`.
 */
export function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value ?? {});
  if (!parsed.success) {
    throw new HttpException(
      {
        code: "VALIDATION_FAILED",
        message: "Check the highlighted fields.",
        fieldErrors: toFieldErrors(parsed.error.issues),
      },
      HttpStatus.BAD_REQUEST,
    );
  }
  return parsed.data;
}

export function toFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? "form");
    (fieldErrors[field] ??= []).push(issue.message);
  }
  return fieldErrors;
}
