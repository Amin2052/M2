export const AUDIT_ACTOR_TYPES = ["STAFF", "SYSTEM"] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

/**
 * Actions are dotted identifiers so a filter can select a family:
 * `auth.login.succeeded`, `auth.login.failed`, `staff.two_factor.enabled`, …
 */
export const AUDIT_ACTIONS = {
  loginSucceeded: "auth.login.succeeded",
  loginFailed: "auth.login.failed",
  lockoutTriggered: "auth.login.locked",
  logout: "auth.logout",
  sessionRevoked: "auth.session.revoked",
  twoFactorEnrolmentStarted: "staff.two_factor.enrolment_started",
  twoFactorEnabled: "staff.two_factor.enabled",
  twoFactorDisabled: "staff.two_factor.disabled",
  passwordResetRequested: "staff.password_reset.requested",
  passwordResetCompleted: "staff.password_reset.completed",
  passwordChanged: "staff.password.changed",
  settingsChanged: "settings.changed",
  otpIssued: "otp.issued",
  otpVerified: "otp.verified",
  otpFailed: "otp.failed",
} as const;

export interface AuditEventInput {
  actorType: AuditActorType;
  actorId: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipAddress?: string | null;
  sessionId?: string | null;
  correlationId?: string | null;
}

export interface AuditEventRecord {
  id: string;
  occurredAt: Date;
  actorType: AuditActorType;
  actorId: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  sessionId: string | null;
}

export interface AuditQuery {
  limit: number;
  /** Opaque keyset cursor returned as `nextCursor` by a previous page. */
  cursor?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  actorId?: string;
}
