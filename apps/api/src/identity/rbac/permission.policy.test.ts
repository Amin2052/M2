import {
  ALL_PERMISSIONS,
  PERMISSIONS,
  SYSTEM_ROLES,
  requiresTwoFactor,
  splitPermissionKey,
} from "@bd/contracts";
import { describe, expect, it } from "vitest";

import { isAllowed, missingPermissions } from "./permission.policy.js";

describe("isAllowed", () => {
  it("denies by default when a required permission is not held", () => {
    expect(isAllowed({ isSuperAdmin: false, permissions: [] }, ["orders.view"])).toBe(false);
    expect(isAllowed({ isSuperAdmin: false, permissions: ["orders.view"] }, ["orders.edit"])).toBe(
      false,
    );
  });

  it("requires every listed permission, not just one", () => {
    const subject = { isSuperAdmin: false, permissions: ["orders.view", "orders.edit"] };

    expect(isAllowed(subject, ["orders.view"])).toBe(true);
    expect(isAllowed(subject, ["orders.view", "orders.edit"])).toBe(true);
    expect(isAllowed(subject, ["orders.view", "payments.refund"])).toBe(false);
  });

  it("grants a super admin every permission", () => {
    expect(isAllowed({ isSuperAdmin: true, permissions: [] }, ["settings.edit"])).toBe(true);
    expect(isAllowed({ isSuperAdmin: true, permissions: [] }, ["anything.at.all"])).toBe(true);
  });

  it("treats an empty requirement as 'any signed-in staff'", () => {
    expect(isAllowed({ isSuperAdmin: false, permissions: [] }, [])).toBe(true);
  });

  it("does not treat a similarly named permission as a match", () => {
    expect(
      isAllowed({ isSuperAdmin: false, permissions: ["orders.view"] }, ["orders.view.all"]),
    ).toBe(false);
  });
});

describe("missingPermissions", () => {
  it("lists what is missing in request order", () => {
    expect(
      missingPermissions({ isSuperAdmin: false, permissions: ["orders.view"] }, [
        "payments.refund",
        "orders.view",
        "settings.edit",
      ]),
    ).toEqual(["payments.refund", "settings.edit"]);
  });

  it("returns nothing for a super admin", () => {
    expect(missingPermissions({ isSuperAdmin: true, permissions: [] }, ["staff.delete"])).toEqual(
      [],
    );
  });
});

describe("permission catalogue", () => {
  it("uses well-formed, unique keys", () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
    for (const key of ALL_PERMISSIONS) {
      const { resource, action } = splitPermissionKey(key);
      expect(resource.length).toBeGreaterThan(0);
      expect(action.length).toBeGreaterThan(0);
      expect(PERMISSIONS[key]).toBeTruthy();
    }
  });

  it("rejects malformed keys", () => {
    expect(() => splitPermissionKey("orders")).toThrow();
    expect(() => splitPermissionKey("orders.")).toThrow();
    expect(() => splitPermissionKey(".view")).toThrow();
  });

  it("defines the six initial roles with only known permissions", () => {
    expect(SYSTEM_ROLES.map((role) => role.name)).toEqual([
      "Super Admin",
      "Store Manager",
      "Product Manager",
      "Order Manager",
      "Marketing & Content Manager",
      "Support Staff",
    ]);
    expect(new Set(SYSTEM_ROLES.map((role) => role.name)).size).toBe(SYSTEM_ROLES.length);

    for (const role of SYSTEM_ROLES) {
      expect(role.permissions.length).toBeGreaterThan(0);
      for (const permission of role.permissions) {
        expect(ALL_PERMISSIONS).toContain(permission);
      }
      expect(new Set(role.permissions).size).toBe(role.permissions.length);
    }
  });

  it("gives the Super Admin role the whole catalogue", () => {
    const [superAdmin] = SYSTEM_ROLES;
    expect(superAdmin?.permissions).toHaveLength(ALL_PERMISSIONS.length);
  });
});

describe("requiresTwoFactor", () => {
  it("is mandatory for super admins and for refund/settings/staff/role holders", () => {
    expect(requiresTwoFactor(true, [])).toBe(true);
    expect(requiresTwoFactor(false, ["payments.refund"])).toBe(true);
    expect(requiresTwoFactor(false, ["settings.edit"])).toBe(true);
    expect(requiresTwoFactor(false, ["staff.create"])).toBe(true);
    expect(requiresTwoFactor(false, ["roles.edit"])).toBe(true);
  });

  it("is not mandatory for read-only or operational permissions", () => {
    expect(requiresTwoFactor(false, ["orders.view", "orders.edit", "inventory.edit"])).toBe(false);
    expect(requiresTwoFactor(false, [])).toBe(false);
  });
});
