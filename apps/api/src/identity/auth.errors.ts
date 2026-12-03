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

export function twoFactorEnrollmentRequired(): AuthException {
  return new AuthException(
    HttpStatus.FORBIDDEN,
    "TWO_FACTOR_ENROLLMENT_REQUIRED",
    "Set up two-factor authentication before signing in.",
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
