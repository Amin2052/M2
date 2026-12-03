import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";

import { authenticationRequired, permissionDenied } from "../auth.errors.js";
import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from "./auth.decorators.js";
import { isAllowed, missingPermissions } from "./permission.policy.js";

/**
 * Global authorisation guard. It runs after `AuthGuard`, reads the permissions
 * declared with `@RequirePermissions(...)`, and denies when any is missing.
 * Enforcement lives on the server only: the admin panel's hidden controls are a
 * convenience, never a control.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic =
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    if (isPublic) return true;

    const required =
      this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const request = context.switchToHttp().getRequest<Request>();
    const actor = request.staffActor;
    if (!actor) throw authenticationRequired();

    const subject = { isSuperAdmin: actor.isSuperAdmin, permissions: actor.permissions };
    if (!isAllowed(subject, required)) {
      const [firstMissing] = missingPermissions(subject, required);
      throw permissionDenied(firstMissing);
    }
    return true;
  }
}
