import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { STAFF_SESSION_COOKIE, type StaffActor, type StaffLoginResponse } from "@bd/contracts";
import { staffLoginSchema } from "@bd/validation";
import type { Request, Response } from "express";

import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { normalizeIpAddress } from "../../common/request-context.js";
import { AuthService } from "./auth.service.js";
import { CurrentStaff, Public } from "../rbac/auth.decorators.js";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StaffLoginResponse> {
    const parsed = staffLoginSchema.safeParse(body);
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

    const result = await this.authService.login(parsed.data.identifier, parsed.data.password, {
      ipAddress: normalizeIpAddress(request.ip),
      userAgent: request.headers["user-agent"] ?? null,
    });

    response.cookie(STAFF_SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.env.NODE_ENV === "production",
      path: "/",
      maxAge: this.env.STAFF_SESSION_TTL_MINUTES * 60_000,
    });

    return { employee: withoutSession(result.actor), expiresAt: result.expiresAt.toISOString() };
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(request.staffToken);
    response.clearCookie(STAFF_SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  me(@CurrentStaff() staff: StaffActor, @Req() request: Request): StaffLoginResponse {
    return {
      employee: withoutSession(staff),
      expiresAt: (request.staffSessionExpiresAt ?? new Date()).toISOString(),
    };
  }
}

function withoutSession(actor: StaffActor): StaffLoginResponse["employee"] {
  const { sessionId: _sessionId, ...employee } = actor;
  return employee;
}

function toFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? "form");
    (fieldErrors[field] ??= []).push(issue.message);
  }
  return fieldErrors;
}
