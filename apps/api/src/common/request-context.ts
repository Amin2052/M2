import { isIP } from "node:net";

import type { Request } from "express";

/** Reads one cookie value from the raw `Cookie` header. */
export function readCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const raw = part.slice(separator + 1).trim();
    if (raw.length === 0) return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }
  return null;
}

/** `Authorization: Bearer <token>` for non-browser clients. */
export function readBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;
  const [scheme, ...rest] = authorizationHeader.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== "bearer") return null;
  const token = rest.join("");
  return token.length > 0 ? token : null;
}

/**
 * Returns a value PostgreSQL will accept in an `inet` column, or null.
 * Express may hand back `::ffff:127.0.0.1`; that is accepted as an IPv6 address.
 */
export function normalizeIpAddress(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return isIP(trimmed) === 0 ? null : trimmed;
}

export interface RequestCredential {
  token: string | null;
  source: "cookie" | "header" | "none";
}

/** Session cookie first (browser), bearer header second (scripts, tests). */
export function readCredential(request: Request, cookieName: string): RequestCredential {
  const cookieToken = readCookie(request.headers.cookie, cookieName);
  if (cookieToken) return { token: cookieToken, source: "cookie" };

  const headerToken = readBearerToken(request.headers.authorization);
  if (headerToken) return { token: headerToken, source: "header" };

  return { token: null, source: "none" };
}

export const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
