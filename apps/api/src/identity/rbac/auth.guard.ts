import { CanActivate, ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { STAFF_SESSION_COOKIE } from "@bd/contracts";
import type { Request } from "express";

import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { readCredential, SAFE_METHODS } from "../../common/request-context.js";
import { AuthService } from "../auth/auth.service.js";
import { authenticationRequired, csrfOriginRejected } from "../auth.errors.js";
import { IS_PUBLIC_KEY } from "./auth.decorators.js";

/**
 * Global session guard. Deny by default: a route is anonymous only when it
 * carries `@Public()`. When the credential arrives as a cookie, unsafe methods
 * must also come from an allow-listed admin origin, which blocks cross-site
 * form posts even if a browser were to send the cookie.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic =
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const credential = readCredential(request, STAFF_SESSION_COOKIE);
    if (!credential.token) throw authenticationRequired();

    if (credential.source === "cookie" && !SAFE_METHODS.has(request.method.toUpperCase())) {
      this.assertAllowedOrigin(request);
    }

    const { actor, expiresAt } = await this.authService.authenticate(credential.token);
    request.staffActor = actor;
    request.staffToken = credential.token;
    request.staffSessionExpiresAt = expiresAt;
    return true;
  }

  private assertAllowedOrigin(request: Request): void {
    const origin = request.headers.origin;
    if (typeof origin !== "string" || !this.env.corsOrigins.includes(origin)) {
      throw csrfOriginRejected();
    }
  }
}
