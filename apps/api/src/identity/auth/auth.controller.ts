import {
  Body,
  Controller,
  Get,
  HttpCode,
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
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  staffLoginSchema,
  twoFactorDisableSchema,
  twoFactorStartSchema,
  twoFactorVerifySchema,
} from "@bd/validation";
import type { CookieOptions, Request, Response } from "express";

import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { normalizeIpAddress } from "../../common/request-context.js";
import { parseInput } from "../../common/validation.js";
import { AuthService } from "./auth.service.js";
import { PasswordResetService } from "../password-reset/password-reset.service.js";
import { CurrentStaff, Public } from "../rbac/auth.decorators.js";
import { TwoFactorService } from "../two-factor/two-factor.service.js";
import type { SessionContext } from "../session/session.service.js";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
    private readonly passwordResetService: PasswordResetService,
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
    const input = parseInput(staffLoginSchema, body);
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
    const input = parseInput(twoFactorVerifySchema, body);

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
    const input = parseInput(twoFactorStartSchema, body);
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
    const input = parseInput(twoFactorVerifySchema, body);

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
    const input = parseInput(twoFactorDisableSchema, body);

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

  /**
   * Password reset request. Answers the same way for every identifier, so the
   * endpoint cannot be used to discover who has an account.
   */
  @Public()
  @Post("password-reset/request")
  @HttpCode(HttpStatus.ACCEPTED)
  async requestPasswordReset(
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ status: "ACCEPTED" }> {
    const input = parseInput(passwordResetRequestSchema, body);
    await this.passwordResetService.request(input.identifier, contextFrom(request));
    return { status: "ACCEPTED" };
  }

  /** Completes a reset and revokes every existing session for the employee. */
  @Public()
  @Post("password-reset/confirm")
  @HttpCode(HttpStatus.NO_CONTENT)
  async confirmPasswordReset(@Body() body: unknown, @Req() request: Request): Promise<void> {
    const input = parseInput(passwordResetConfirmSchema, body);
    await this.passwordResetService.confirm(input.token, input.password, contextFrom(request));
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
