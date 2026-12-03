import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { PermissionKey, StaffActor } from "@bd/contracts";
import type { Request } from "express";

import { authenticationRequired } from "../auth.errors.js";

export const IS_PUBLIC_KEY = "identity:isPublic";
export const PERMISSIONS_KEY = "identity:permissions";

/** Marks a route as reachable without a session. Everything else needs one. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Declares the permissions a route needs. All of them must be held. Omitting it
 * only requires a signed-in employee; it never grants anonymous access.
 */
export const RequirePermissions = (
  ...permissions: PermissionKey[]
): MethodDecorator & ClassDecorator => SetMetadata(PERMISSIONS_KEY, permissions);

declare module "express-serve-static-core" {
  interface Request {
    staffActor?: StaffActor;
    staffToken?: string;
    staffSessionExpiresAt?: Date;
  }
}

/** Resolved by `AuthGuard`; throws if the route was reached without a session. */
export const CurrentStaff = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffActor => {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.staffActor) throw authenticationRequired();
    return request.staffActor;
  },
);
