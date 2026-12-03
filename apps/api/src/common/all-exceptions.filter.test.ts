import { describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  type ArgumentsHost,
} from "@nestjs/common";
import type { Response } from "express";

import { AllExceptionsFilter } from "./all-exceptions.filter.js";

interface Recorded {
  status: number | null;
  body: unknown;
}

function run(
  exception: unknown,
  locals: Record<string, unknown> = { correlationId: "corr-123" },
  headersSent = false,
): Recorded {
  const recorded: Recorded = { status: null, body: null };
  const response = {
    headersSent,
    locals,
    status(code: number) {
      recorded.status = code;
      return this;
    },
    json(body: unknown) {
      recorded.body = body;
      return this;
    },
  } as unknown as Response;

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({}),
      getNext: () => undefined,
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);
  return recorded;
}

describe("AllExceptionsFilter", () => {
  it("adds the correlation ID to a structured exception body", () => {
    const result = run(new ForbiddenException({ code: "PERMISSION_DENIED", message: "Nope." }));

    expect(result.status).toBe(403);
    expect(result.body).toEqual({
      code: "PERMISSION_DENIED",
      message: "Nope.",
      correlationId: "corr-123",
    });
  });

  it("preserves field errors from a validation failure", () => {
    const result = run(
      new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "Check the highlighted fields.",
        fieldErrors: { identifier: ["Enter your employee ID or email"] },
      }),
    );

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({
      code: "VALIDATION_FAILED",
      fieldErrors: { identifier: ["Enter your employee ID or email"] },
      correlationId: "corr-123",
    });
  });

  it("maps a plain string exception to a code derived from the status", () => {
    const result = run(new NotFoundException("No such order"));

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      code: "NOT_FOUND",
      message: "No such order",
      correlationId: "corr-123",
    });
  });

  it("joins array messages instead of dropping them", () => {
    const result = run(new HttpException({ message: ["a is required", "b is required"] }, 400));

    expect(result.body).toMatchObject({
      code: "BAD_REQUEST",
      message: "a is required; b is required",
    });
  });

  it("never leaks an unhandled error message or stack", () => {
    const result = run(new Error("connection to postgres://user:pass@host failed"));

    expect(result.status).toBe(500);
    expect(result.body).toEqual({
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
      correlationId: "corr-123",
    });
    expect(JSON.stringify(result.body)).not.toContain("postgres://");
  });

  it("falls back to a placeholder correlation ID when the middleware did not run", () => {
    const result = run(new ForbiddenException("nope"), {});

    expect(result.body).toMatchObject({ correlationId: "unknown" });
  });

  it("does not write when the response already started", () => {
    const json = vi.fn();
    const response = {
      headersSent: true,
      locals: {},
      status: () => ({ json }),
    } as unknown as Response;
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({}),
        getNext: () => undefined,
      }),
    } as unknown as ArgumentsHost;

    new AllExceptionsFilter().catch(new Error("late"), host);

    expect(json).not.toHaveBeenCalled();
  });
});
