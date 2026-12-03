import {
  ALL_PERMISSIONS,
  PERMISSIONS,
  SYSTEM_ROLES,
  isSensitivePermission,
  splitPermissionKey,
} from "@bd/contracts";

import { PrismaClient } from "../src/generated/prisma/client.js";

/**
 * Idempotent reference data for staff access control: the permission catalogue
 * and the six initial roles. Contains no employee, no credential and no business
 * data, so it is safe to run against any environment.
 *
 * Run with `npm run prisma:seed -w @bd/api` after migrations.
 */
const prisma = new PrismaClient();

async function syncPermissions(): Promise<void> {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    const { resource, action } = splitPermissionKey(key);
    const isSensitive = isSensitivePermission(key);
    await prisma.permission.upsert({
      where: { key },
      create: { key, resource, action, description, isSensitive },
      update: { resource, action, description, isSensitive },
    });
  }

  // `role_permissions` cascades, so a retired key cannot leave dangling grants.
  const removed = await prisma.permission.deleteMany({
    where: { key: { notIn: [...ALL_PERMISSIONS] } },
  });
  if (removed.count > 0) {
    console.warn(`Removed ${removed.count} permission(s) that are no longer in the catalogue.`);
  }
}

async function syncRoles(): Promise<void> {
  for (const definition of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { name: definition.name },
      create: {
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
      update: { description: definition.description, isSystem: true },
    });

    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permissionKey: { notIn: [...definition.permissions] } },
    });
    await prisma.rolePermission.createMany({
      data: definition.permissions.map((permissionKey) => ({
        roleId: role.id,
        permissionKey,
      })),
      skipDuplicates: true,
    });
  }
}

async function main(): Promise<void> {
  await syncPermissions();
  await syncRoles();
  console.log(
    `Seeded ${ALL_PERMISSIONS.length} permissions and ${SYSTEM_ROLES.length} system roles.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
