import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

/**
 * Turns every failure into the `ApiErrorBody` envelope the API contract and
 * `docs/api/openapi.yaml` promise: `{ code, message, correlationId, fieldErrors? }`.
 *
 * Unhandled errors are logged with their stack and answered with a generic
 * message, so an internal failure never leaks a driver message, a query, a path
 * or a secret to the client.
 */
const STATUS_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "AUTHENTICATION_REQUIRED",
  403: "PERMISSION_DENIED",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  406: "NOT_ACCEPTABLE",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE_ENTITY",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

export interface ApiErrorPayload {
  code: string;
  message: string;
  correlationId: string;
  fieldErrors?: Record<string, string[]>;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;

    const correlationId = readCorrelationId(response);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      response.status(status).json({ ...describeHttpException(exception, status), correlationId });
      return;
    }

    this.logger.error(
      `Unhandled error [${correlationId}]: ${exception instanceof Error ? exception.message : String(exception)}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
      correlationId,
    } satisfies ApiErrorPayload);
  }
}

function describeHttpException(
  exception: HttpException,
  status: number,
): Omit<ApiErrorPayload, "correlationId"> {
  const fallbackCode = STATUS_CODES[status] ?? "ERROR";
  const body = exception.getResponse();

  if (typeof body === "string") {
    return { code: fallbackCode, message: body };
  }

  if (typeof body !== "object" || body === null) {
    return { code: fallbackCode, message: exception.message };
  }

  const record = body as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : fallbackCode;

  const message = Array.isArray(record.message)
    ? record.message.join("; ")
    : typeof record.message === "string"
      ? record.message
      : exception.message;

  const fieldErrors = isFieldErrors(record.fieldErrors) ? record.fieldErrors : undefined;

  return fieldErrors ? { code, message, fieldErrors } : { code, message };
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).every(
    (entry) => Array.isArray(entry) && entry.every((item) => typeof item === "string"),
  );
}

function readCorrelationId(response: Response): string {
  const locals = response.locals as Record<string, unknown> | undefined;
  const value = locals?.correlationId;
  return typeof value === "string" && value.length > 0 ? value : "unknown";
}
