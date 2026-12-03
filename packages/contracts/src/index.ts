/** Shared API transport contracts (workplan section 7). */

export * from "./identity.js";

export const API_V1_PREFIX = "/api/v1";
export const API_DEFAULT_VERSION = "v1";

export type ServiceName = "api" | "worker" | "storefront" | "admin";
export type HealthStatus = "ok" | "degraded";

export interface HealthCheck {
  name: string;
  status: HealthStatus;
  /** Present only for checks that need to explain a non-ok status. */
  detail?: string;
}

export interface HealthResponse {
  status: HealthStatus;
  service: ServiceName;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: HealthCheck[];
}

/** Machine-readable error envelope used by every API error response. */
export interface ApiErrorBody {
  code: string;
  message: string;
  correlationId: string;
  fieldErrors?: Record<string, string[]>;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export const SUPPORTED_LOCALES = ["en", "bn"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
