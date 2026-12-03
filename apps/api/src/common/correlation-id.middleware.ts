import { randomUUID } from "node:crypto";

import type { NextFunction, Request, Response } from "express";

export const CORRELATION_ID_HEADER = "x-correlation-id";

/**
 * Ensures every request carries a correlation ID that is echoed back and can be
 * attached to structured logs (workplan sections 7 and 13).
 */
export function correlationIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const incoming = request.header(CORRELATION_ID_HEADER);
  const correlationId = incoming && incoming.length <= 128 ? incoming : randomUUID();

  response.locals.correlationId = correlationId;
  response.setHeader(CORRELATION_ID_HEADER, correlationId);
  next();
}
