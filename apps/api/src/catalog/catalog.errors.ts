import { HttpException, HttpStatus } from "@nestjs/common";
import type { CatalogStatus } from "@bd/contracts";

/** Catalog failures carry the same `ApiErrorBody` codes as the rest of the API. */
export function catalogNotFound(what: string): HttpException {
  return new HttpException(
    { code: "NOT_FOUND", message: `${what} was not found.` },
    HttpStatus.NOT_FOUND,
  );
}

export function invalidCatalogTransition(from: CatalogStatus, to: CatalogStatus): HttpException {
  return new HttpException(
    {
      code: "CATALOG_INVALID_TRANSITION",
      message: `A ${from.toLowerCase().replace("_", " ")} record cannot become ${to
        .toLowerCase()
        .replace("_", " ")}.`,
    },
    HttpStatus.CONFLICT,
  );
}

export function notPublishable(blockers: readonly string[]): HttpException {
  return new HttpException(
    {
      code: "CATALOG_NOT_PUBLISHABLE",
      message: "This product is not ready to publish.",
      fieldErrors: { product: blockers },
    },
    HttpStatus.CONFLICT,
  );
}

export function catalogConflict(code: string, message: string): HttpException {
  return new HttpException({ code, message }, HttpStatus.CONFLICT);
}

export function catalogInvalid(message: string, field?: string): HttpException {
  return new HttpException(
    { code: "VALIDATION_FAILED", message, fieldErrors: field ? { [field]: [message] } : undefined },
    HttpStatus.BAD_REQUEST,
  );
}
