import { HttpException, HttpStatus } from "@nestjs/common";

/** Inventory failures use the same `ApiErrorBody` envelope as the rest of the API. */
export function inventoryNotFound(what: string): HttpException {
  return new HttpException(
    { code: "NOT_FOUND", message: `${what} was not found.` },
    HttpStatus.NOT_FOUND,
  );
}

/**
 * 409 rather than 400: the request was well formed, the current stock simply
 * cannot satisfy it. The client should re-read availability and tell the shopper.
 */
export function insufficientStock(message: string, code = "INSUFFICIENT_STOCK"): HttpException {
  return new HttpException({ code, message }, HttpStatus.CONFLICT);
}

export function inventoryConflict(code: string, message: string): HttpException {
  return new HttpException({ code, message }, HttpStatus.CONFLICT);
}

export function invalidStockInput(message: string, field?: string): HttpException {
  return new HttpException(
    { code: "VALIDATION_FAILED", message, fieldErrors: field ? { [field]: [message] } : undefined },
    HttpStatus.BAD_REQUEST,
  );
}
