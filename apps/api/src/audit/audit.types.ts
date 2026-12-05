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
  categoryCreated: "catalog.category.created",
  categoryUpdated: "catalog.category.updated",
  categoryStatusChanged: "catalog.category.status_changed",
  categoryDeleted: "catalog.category.deleted",
  brandCreated: "catalog.brand.created",
  brandUpdated: "catalog.brand.updated",
  brandStatusChanged: "catalog.brand.status_changed",
  brandDeleted: "catalog.brand.deleted",
  productCreated: "catalog.product.created",
  productUpdated: "catalog.product.updated",
  productStatusChanged: "catalog.product.status_changed",
  productPublished: "catalog.product.published",
  productDeleted: "catalog.product.deleted",
  mediaAdded: "catalog.media.added",
  mediaRemoved: "catalog.media.removed",
  productChangeRequested: "catalog.product.change_requested",
  productChangeApproved: "catalog.product.change_approved",
  productChangeRejected: "catalog.product.change_rejected",
  inventoryAdjusted: "inventory.stock.adjusted",
  inventoryBulkUpdated: "inventory.stock.bulk_updated",
  inventoryThresholdChanged: "inventory.stock.threshold_changed",
  inventoryReservationReleased: "inventory.reservation.released",
  inventoryLowStock: "inventory.stock.low",
  restockSubscribed: "inventory.restock.subscribed",
  restockNotified: "inventory.restock.notified",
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
