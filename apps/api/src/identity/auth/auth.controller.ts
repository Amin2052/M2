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
import {
  STAFF_SESSION_COOKIE,
  type StaffActor,
  type StaffLoginOutcome,
  type StaffLoginResponse,
  type TwoFactorConfirmationResponse,
  type TwoFactorEnrolmentResponse,
} from "@bd/contracts";
import {
  staffLoginSchema,
  twoFactorDisableSchema,
  twoFactorStartSchema,
  twoFactorVerifySchema,
} from "@bd/validation";
import type { CookieOptions, Request, Response } from "express";
import type { ZodType } from "zod";

import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { normalizeIpAddress } from "../../common/request-context.js";
import { AuthService } from "./auth.service.js";
import { CurrentStaff, Public } from "../rbac/auth.decorators.js";
import { TwoFactorService } from "../two-factor/two-factor.service.js";
import type { SessionContext } from "../session/session.service.js";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  /**
   * Password step. A privileged account gets a challenge instead of a session:
   * `TWO_FACTOR_REQUIRED` to verify, or `TWO_FACTOR_ENROLLMENT_REQUIRED` when the
   * account has no factor yet.
   */
  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StaffLoginOutcome> {
    const input = parseBody(staffLoginSchema, body);
    const context = contextFrom(request);

    const result = await this.authService.login(input.identifier, input.password, context);
    if (result.status === "AUTHENTICATED") {
      this.setSessionCookie(response, result.session.token);
      return toLoginResponse(result.session.actor, result.session.expiresAt);
    }

    const ticket = await this.twoFactorService.beginChallenge(result.employee, context);
    return {
      status: ticket.purpose === "LOGIN" ? "TWO_FACTOR_REQUIRED" : "TWO_FACTOR_ENROLLMENT_REQUIRED",
      challengeToken: ticket.token,
      expiresAt: ticket.expiresAt.toISOString(),
    };
  }

  /** Second step: exchange the challenge and a TOTP or recovery code for a session. */
  @Public()
  @Post("2fa/login")
  @HttpCode(HttpStatus.OK)
  async completeTwoFactorLogin(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StaffLoginResponse> {
    const input = parseBody(twoFactorVerifySchema, body);

    const session = await this.twoFactorService.completeLogin(
      input.challengeToken,
      input.code,
      contextFrom(request),
    );

    this.setSessionCookie(response, session.token);
    return toLoginResponse(session.actor, session.expiresAt);
  }

  /** Starts pairing an authenticator app for a challenge already issued. */
  @Public()
  @Post("2fa/enrol")
  @HttpCode(HttpStatus.OK)
  async startEnrolment(@Body() body: unknown): Promise<TwoFactorEnrolmentResponse> {
    const input = parseBody(twoFactorStartSchema, body);
    return this.twoFactorService.startEnrolment(input.challengeToken);
  }

  /**
   * Confirms pairing, activates 2FA, returns the recovery codes once and opens
   * the first session.
   */
  @Public()
  @Post("2fa/enrol/confirm")
  @HttpCode(HttpStatus.CREATED)
  async confirmEnrolment(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TwoFactorConfirmationResponse> {
    const input = parseBody(twoFactorVerifySchema, body);

    const result = await this.twoFactorService.confirmEnrolment(
      input.challengeToken,
      input.code,
      contextFrom(request),
    );

    this.setSessionCookie(response, result.session.token);
    return {
      ...toLoginResponse(result.session.actor, result.session.expiresAt),
      recoveryCodes: result.recoveryCodes,
    };
  }

  /**
   * Turns 2FA off where policy allows it. Every session is revoked, because the
   * account is now protected by one factor only.
   */
  @Post("2fa/disable")
  @HttpCode(HttpStatus.NO_CONTENT)
  async disableTwoFactor(
    @CurrentStaff() staff: StaffActor,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const input = parseBody(twoFactorDisableSchema, body);

    await this.twoFactorService.disable(staff.employeeId, input.password, input.code);
    response.clearCookie(STAFF_SESSION_COOKIE, { path: "/" });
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

  private setSessionCookie(response: Response, token: string): void {
    response.cookie(STAFF_SESSION_COOKIE, token, this.sessionCookieOptions());
  }

  private sessionCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: "lax",
      secure: this.env.NODE_ENV === "production",
      path: "/",
      maxAge: this.env.STAFF_SESSION_TTL_MINUTES * 60_000,
    };
  }
}

function contextFrom(request: Request): SessionContext {
  return {
    ipAddress: normalizeIpAddress(request.ip),
    userAgent: request.headers["user-agent"] ?? null,
  };
}

function toLoginResponse(actor: StaffActor, expiresAt: Date): StaffLoginResponse {
  return { employee: withoutSession(actor), expiresAt: expiresAt.toISOString() };
}

function withoutSession(actor: StaffActor): StaffLoginResponse["employee"] {
  const { sessionId: _sessionId, ...employee } = actor;
  return employee;
}

function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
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
  return parsed.data;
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
