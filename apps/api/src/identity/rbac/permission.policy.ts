/**
 * The single authorisation rule for staff actions: permission comes from the
 * employee's role, super admins hold everything, and anything not explicitly
 * granted is denied (workplan section 7, deny by default).
 *
 * There are no per-user overrides or location scopes — both are excluded by the
 * workplan's scope lock.
 */
export interface PermissionSubject {
  isSuperAdmin: boolean;
  permissions: readonly string[];
}

/** Every required permission must be held. An empty requirement means "any signed-in staff". */
export function isAllowed(subject: PermissionSubject, required: readonly string[]): boolean {
  if (required.length === 0) return true;
  if (subject.isSuperAdmin) return true;

  const granted = new Set(subject.permissions);
  return required.every((permission) => granted.has(permission));
}

/** The permissions the subject is missing, in the order they were requested. */
export function missingPermissions(
  subject: PermissionSubject,
  required: readonly string[],
): string[] {
  if (subject.isSuperAdmin) return [];
  const granted = new Set(subject.permissions);
  return required.filter((permission) => !granted.has(permission));
}
