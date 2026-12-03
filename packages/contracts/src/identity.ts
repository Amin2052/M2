/**
 * Staff identity and access-control contracts shared by the API and the admin
 * panel (workplan section 5, identity/access).
 *
 * Permission keys are `<resource>.<action>`. The API enforces them server-side;
 * the admin panel only uses them to hide controls it cannot use.
 */

export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "publish",
  "refund",
  "export",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

/**
 * The complete permission catalogue. Keys are stable identifiers stored in the
 * database and referenced by roles and API guards — never rename one without a
 * data migration.
 */
export const PERMISSIONS = {
  "dashboard.view": "View the admin dashboard and summary metrics",
  "catalog.view": "View categories, brands and products",
  "catalog.create": "Create categories, brands and products",
  "catalog.edit": "Edit categories, brands and products",
  "catalog.delete": "Delete categories, brands and products",
  "catalog.publish": "Approve and publish product changes",
  "catalog.export": "Export catalog data",
  "inventory.view": "View stock levels and movements",
  "inventory.edit": "Adjust stock and import stock quantities",
  "inventory.export": "Export stock data",
  "orders.view": "View orders and customer contact details",
  "orders.edit": "Update order status, notes and documents",
  "orders.export": "Export order data",
  "payments.view": "View payment attempts and transactions",
  "payments.refund": "Issue and record refunds",
  "coupons.view": "View coupons and promotions",
  "coupons.create": "Create coupons and promotions",
  "coupons.edit": "Edit coupons and promotions",
  "coupons.delete": "Delete coupons and promotions",
  "shipping.view": "View shipping zones, rates and shipments",
  "shipping.edit": "Edit shipping zones, rates and shipments",
  "content.view": "View pages, banners, navigation and FAQ content",
  "content.edit": "Edit pages, banners, navigation and FAQ content",
  "content.publish": "Publish content",
  "reviews.view": "View customer reviews awaiting moderation",
  "reviews.publish": "Approve or reject customer reviews",
  "inquiries.view": "View support inquiries",
  "inquiries.edit": "Reply to and close support inquiries",
  "newsletter.view": "View newsletter subscriptions",
  "newsletter.export": "Export newsletter subscriptions",
  "staff.view": "View staff accounts",
  "staff.create": "Create staff accounts",
  "staff.edit": "Edit staff accounts, roles and suspensions",
  "staff.delete": "Disable staff accounts",
  "roles.view": "View roles and their permissions",
  "roles.edit": "Create and edit roles and their permissions",
  "settings.view": "View store settings and branding",
  "settings.edit": "Change store settings and branding",
  "reports.view": "View sales and operational reports",
  "reports.export": "Export report data",
  "audit.view": "View the audit log",
  "notifications.view": "View notification templates and delivery history",
  "notifications.edit": "Edit notification templates",
} as const satisfies Record<string, string>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

/** Permissions that force 2FA on any role holding them (workplan section 2). */
export const SENSITIVE_PERMISSION_PREFIXES = [
  "payments.",
  "settings.",
  "staff.",
  "roles.",
  "audit.",
] as const;

export function splitPermissionKey(key: string): { resource: string; action: string } {
  const separator = key.lastIndexOf(".");
  if (separator <= 0 || separator === key.length - 1) {
    throw new Error(`Invalid permission key: ${key}`);
  }
  return { resource: key.slice(0, separator), action: key.slice(separator + 1) };
}

export function isPermissionKey(value: string): value is PermissionKey {
  return Object.prototype.hasOwnProperty.call(PERMISSIONS, value);
}

export function isSensitivePermission(key: string): boolean {
  return SENSITIVE_PERMISSION_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** 2FA is mandatory for a super admin and for any role holding a sensitive permission. */
export function requiresTwoFactor(isSuperAdmin: boolean, permissions: readonly string[]): boolean {
  return isSuperAdmin || permissions.some((permission) => isSensitivePermission(permission));
}

export interface SystemRoleDefinition {
  name: string;
  description: string;
  permissions: readonly PermissionKey[];
}

const CATALOG_ALL = ALL_PERMISSIONS;
const CONTENT_EDIT: PermissionKey[] = ALL_PERMISSIONS.filter(
  (key) =>
    key.startsWith("catalog.") ||
    key.startsWith("content.") ||
    key.startsWith("reviews.") ||
    key.startsWith("coupons."),
);

/** The six initial roles required by the workplan, seeded by `prisma/seed.ts`. */
export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = [
  {
    name: "Super Admin",
    description: "Full access to every admin capability, including staff and settings.",
    permissions: CATALOG_ALL,
  },
  {
    name: "Store Manager",
    description: "Runs day-to-day operations: catalog, stock, orders and content.",
    permissions: ALL_PERMISSIONS.filter(
      (key) => !key.startsWith("staff.") && !key.startsWith("roles."),
    ),
  },
  {
    name: "Product Manager",
    description: "Owns the catalog, product media and stock levels.",
    permissions: ALL_PERMISSIONS.filter(
      (key) =>
        key.startsWith("catalog.") ||
        key.startsWith("inventory.") ||
        key === "dashboard.view" ||
        key === "reports.view",
    ),
  },
  {
    name: "Order Manager",
    description: "Owns order processing, payments visibility and shipping.",
    permissions: ALL_PERMISSIONS.filter(
      (key) =>
        key.startsWith("orders.") ||
        key.startsWith("shipping.") ||
        key === "payments.view" ||
        key === "dashboard.view" ||
        key === "reports.view",
    ),
  },
  {
    name: "Marketing & Content Manager",
    description: "Owns content, banners, coupons and newsletter audiences.",
    permissions: [
      ...CONTENT_EDIT.filter((key) => key !== "catalog.delete"),
      "dashboard.view",
      "reports.view",
    ],
  },
  {
    name: "Support Staff",
    description: "Read-only access plus inquiry handling for customer support.",
    permissions: [
      "dashboard.view",
      "catalog.view",
      "inventory.view",
      "orders.view",
      "shipping.view",
      "content.view",
      "reviews.view",
      "inquiries.view",
      "inquiries.edit",
    ],
  },
];

/** Name of the HttpOnly session cookie used by the admin panel. */
export const STAFF_SESSION_COOKIE = "bd_staff_session";

/** Request property the authenticated staff actor is attached to. */
export const STAFF_ACTOR_REQUEST_KEY = "staffActor";

export interface StaffActor {
  employeeId: string;
  employeeCode: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: PermissionKey[];
  sessionId: string;
}

export interface StaffLoginResponse {
  employee: Omit<StaffActor, "sessionId">;
  expiresAt: string;
}

export const TWO_FACTOR_DIGITS = 6;
export const TWO_FACTOR_PERIOD_SECONDS = 30;

/**
 * Returned by the password step when a second factor is still needed. No
 * session exists yet: the client exchanges the challenge token plus a TOTP or
 * recovery code for a session.
 */
export interface TwoFactorChallengeResponse {
  status: "TWO_FACTOR_REQUIRED" | "TWO_FACTOR_ENROLLMENT_REQUIRED";
  challengeToken: string;
  expiresAt: string;
}

export type StaffLoginOutcome = StaffLoginResponse | TwoFactorChallengeResponse;

/** Shown once when an authenticator app is being paired. */
export interface TwoFactorEnrolmentResponse {
  otpauthUrl: string;
  secret: string;
  digits: number;
  period: number;
}

/** Recovery codes are returned once, at confirmation, and never again. */
export interface TwoFactorConfirmationResponse extends StaffLoginResponse {
  recoveryCodes: string[];
}

export type AuthErrorCode =
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_SUSPENDED"
  | "TWO_FACTOR_ENROLLMENT_REQUIRED"
  | "TWO_FACTOR_INVALID_CODE"
  | "TWO_FACTOR_CHALLENGE_INVALID"
  | "TWO_FACTOR_ALREADY_ENROLLED"
  | "TWO_FACTOR_NOT_ENROLLED"
  | "TWO_FACTOR_REQUIRED_BY_POLICY"
  | "TWO_FACTOR_UNAVAILABLE"
  | "AUTHENTICATION_REQUIRED"
  | "SESSION_EXPIRED"
  | "PERMISSION_DENIED"
  | "CSRF_ORIGIN_REJECTED"
  | "TOO_MANY_ATTEMPTS"
  | "VALIDATION_FAILED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";
