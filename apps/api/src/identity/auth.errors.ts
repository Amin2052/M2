import { HttpException, HttpStatus } from "@nestjs/common";
import type { AuthErrorCode } from "@bd/contracts";

/**
 * Authentication and authorisation failures always answer with a small,
 * machine-readable body. Messages never distinguish "no such account" from
 * "wrong password" (workplan section 7: no account enumeration).
 */
export class AuthException extends HttpException {
  constructor(status: HttpStatus, code: AuthErrorCode, message: string) {
    super({ code, message }, status);
  }
}

export function invalidCredentials(): AuthException {
  return new AuthException(
    HttpStatus.UNAUTHORIZED,
    "INVALID_CREDENTIALS",
    "The employee ID or password is incorrect.",
  );
}

export function authenticationRequired(): AuthException {
  return new AuthException(
    HttpStatus.UNAUTHORIZED,
    "AUTHENTICATION_REQUIRED",
    "Sign in to continue.",
  );
}

export function sessionExpired(): AuthException {
  return new AuthException(
    HttpStatus.UNAUTHORIZED,
    "SESSION_EXPIRED",
    "Your session has ended. Sign in again.",
  );
}

export function permissionDenied(permission?: string): AuthException {
  return new AuthException(
    HttpStatus.FORBIDDEN,
    "PERMISSION_DENIED",
    permission
      ? `You do not have the "${permission}" permission.`
      : "You do not have access to this action.",
  );
}

export function twoFactorChallengeInvalid(): AuthException {
  return new AuthException(
    HttpStatus.UNAUTHORIZED,
    "TWO_FACTOR_CHALLENGE_INVALID",
    "That verification step has expired. Sign in again.",
  );
}

export function twoFactorInvalidCode(): AuthException {
  return new AuthException(
    HttpStatus.UNAUTHORIZED,
    "TWO_FACTOR_INVALID_CODE",
    "That code is not valid. Try the current code from your authenticator app.",
  );
}

export function twoFactorAlreadyEnrolled(): AuthException {
  return new AuthException(
    HttpStatus.CONFLICT,
    "TWO_FACTOR_ALREADY_ENROLLED",
    "Two-factor authentication is already active for this account.",
  );
}

export function twoFactorNotEnrolled(): AuthException {
  return new AuthException(
    HttpStatus.CONFLICT,
    "TWO_FACTOR_NOT_ENROLLED",
    "Two-factor authentication is not active for this account.",
  );
}

export function twoFactorRequiredByPolicy(): AuthException {
  return new AuthException(
    HttpStatus.FORBIDDEN,
    "TWO_FACTOR_REQUIRED_BY_POLICY",
    "Your role requires two-factor authentication, so it cannot be turned off.",
  );
}

export function twoFactorUnavailable(): AuthException {
  return new AuthException(
    HttpStatus.SERVICE_UNAVAILABLE,
    "TWO_FACTOR_UNAVAILABLE",
    "Two-factor authentication is not configured on this server.",
  );
}

export function tooManyAttempts(): AuthException {
  return new AuthException(
    HttpStatus.TOO_MANY_REQUESTS,
    "TOO_MANY_ATTEMPTS",
    "Too many sign-in attempts. Wait a minute and try again.",
  );
}

export function csrfOriginRejected(): AuthException {
  return new AuthException(
    HttpStatus.FORBIDDEN,
    "CSRF_ORIGIN_REJECTED",
    "This request did not come from an allowed admin origin.",
  );
}
