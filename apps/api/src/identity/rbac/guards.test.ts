import { describe, expect, it } from "vitest";
import { HttpException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { STAFF_SESSION_COOKIE, type StaffActor } from "@bd/contracts";
import type { Request } from "express";

import { loadEnv } from "../../config/env.js";
import type { AuthService } from "../auth/auth.service.js";
import { AuthGuard } from "./auth.guard.js";
import { PermissionsGuard } from "./permissions.guard.js";

const ACTOR: StaffActor = {
  employeeId: "11111111-1111-1111-1111-111111111111",
  employeeCode: "EMP-1001",
  email: "manager@example.com",
  fullName: "Store Manager",
  roleId: "22222222-2222-2222-2222-222222222222",
  roleName: "Store Manager",
  isSuperAdmin: false,
  permissions: ["orders.view"],
  sessionId: "33333333-3333-3333-3333-333333333333",
};

function contextFor(request: Partial<Request>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
      getNext: () => undefined,
    }),
    getHandler: () => () => undefined,
    getClass: () => class Test {},
  } as unknown as ExecutionContext;
}

function reflectorWith(values: { public?: boolean; permissions?: string[] }): Reflector {
  return {
    getAllAndOverride: (key: string) => {
      if (key === "identity:isPublic") return values.public;
      if (key === "identity:permissions") return values.permissions;
      return undefined;
    },
  } as unknown as Reflector;
}

function authServiceStub(actor: StaffActor = ACTOR, expiresAt = new Date()): AuthService {
  return {
    authenticate: () => Promise.resolve({ actor, token: "ignored", expiresAt }),
  } as unknown as AuthService;
}

const env = loadEnv({
  NODE_ENV: "test",
  CORS_ALLOWED_ORIGINS: "http://localhost:3001",
});

describe("AuthGuard", () => {
  it("allows a public route without a credential", async () => {
    const guard = new AuthGuard(reflectorWith({ public: true }), authServiceStub(), env);
    await expect(guard.canActivate(contextFor({}))).resolves.toBe(true);
  });

  it("rejects a route without a credential", async () => {
    const guard = new AuthGuard(reflectorWith({}), authServiceStub(), env);

    const attempt = guard.canActivate(contextFor({ method: "GET", headers: {} }));
    await expect(attempt).rejects.toBeInstanceOf(HttpException);
    await attempt.catch((error: HttpException) => {
      expect(error.getStatus()).toBe(401);
      expect(error.getResponse()).toMatchObject({ code: "AUTHENTICATION_REQUIRED" });
    });
  });

  it("attaches the actor when the session cookie is valid", async () => {
    const guard = new AuthGuard(reflectorWith({}), authServiceStub(), env);
    const request: Partial<Request> = {
      method: "GET",
      headers: { cookie: `${STAFF_SESSION_COOKIE}=token-value` },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.staffActor?.employeeId).toBe(ACTOR.employeeId);
    expect(request.staffToken).toBe("token-value");
  });

  it("rejects a cookie-authenticated write from a foreign origin", async () => {
    const guard = new AuthGuard(reflectorWith({}), authServiceStub(), env);
    const request: Partial<Request> = {
      method: "POST",
      headers: {
        cookie: `${STAFF_SESSION_COOKIE}=token-value`,
        origin: "https://attacker.example",
      },
    };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(HttpException);
    expect(request.staffActor).toBeUndefined();
  });

  it("accepts a cookie-authenticated write from an allow-listed origin", async () => {
    const guard = new AuthGuard(reflectorWith({}), authServiceStub(), env);
    const request: Partial<Request> = {
      method: "POST",
      headers: {
        cookie: `${STAFF_SESSION_COOKIE}=token-value`,
        origin: "http://localhost:3001",
      },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
  });

  it("does not require an origin for a bearer token", async () => {
    const guard = new AuthGuard(reflectorWith({}), authServiceStub(), env);
    const request: Partial<Request> = {
      method: "POST",
      headers: { authorization: "Bearer token-value" },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
  });
});

describe("PermissionsGuard", () => {
  const guard = (permissions: string[]) => new PermissionsGuard(reflectorWith({ permissions }));

  it("allows a route with no declared permission when signed in", () => {
    const request: Partial<Request> = { staffActor: ACTOR };
    expect(guard([]).canActivate(contextFor(request))).toBe(true);
  });

  it("allows a route whose permission the actor holds", () => {
    const request: Partial<Request> = { staffActor: ACTOR };
    expect(guard(["orders.view"]).canActivate(contextFor(request))).toBe(true);
  });

  it("denies a route whose permission the actor lacks", () => {
    const request: Partial<Request> = { staffActor: ACTOR };
    const result = () => guard(["payments.refund"]).canActivate(contextFor(request));

    expect(result).toThrow(HttpException);
    try {
      result();
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(403);
      expect((error as HttpException).getResponse()).toMatchObject({ code: "PERMISSION_DENIED" });
    }
  });

  it("denies when the actor is missing even if no permission is declared", () => {
    expect(() => guard([]).canActivate(contextFor({}))).toThrow(HttpException);
  });

  it("lets a super admin through any permission check", () => {
    const request: Partial<Request> = { staffActor: { ...ACTOR, isSuperAdmin: true } };
    expect(guard(["settings.edit", "staff.delete"]).canActivate(contextFor(request))).toBe(true);
  });

  it("skips public routes", () => {
    const publicGuard = new PermissionsGuard(
      reflectorWith({ public: true, permissions: ["staff.edit"] }),
    );
    expect(publicGuard.canActivate(contextFor({}))).toBe(true);
  });
});
