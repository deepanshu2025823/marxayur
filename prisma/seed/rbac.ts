import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ALL_PERMISSIONS, DEFAULT_ROLES } from "../../src/lib/permissions";

export async function seedRbac(db: PrismaClient) {
  for (const p of ALL_PERMISSIONS) {
    await db.permission.upsert({ where: { key: p.key }, update: { label: p.label, module: p.module, action: p.action }, create: p });
  }
  const perms = await db.permission.findMany();
  const byKey = new Map(perms.map((p) => [p.key, p.id]));
  for (const r of DEFAULT_ROLES) {
    const role = await db.role.upsert({
      where: { key: r.key },
      update: { name: r.name, level: r.level, description: r.description, isSystem: true },
      create: { key: r.key, name: r.name, level: r.level, description: r.description, isSystem: true },
    });
    // Only populate defaults when role has no permissions yet (don't clobber Super Admin edits)
    const count = await db.rolePermission.count({ where: { roleId: role.id } });
    if (count === 0) {
      await db.rolePermission.createMany({
        data: r.perms.filter((k) => byKey.has(k)).map((k) => ({ roleId: role.id, permissionId: byKey.get(k)! })),
        skipDuplicates: true,
      });
    }
  }
  const email = (process.env.SUPERADMIN_EMAIL || "").toLowerCase();
  const pw = process.env.SUPERADMIN_PASSWORD || "";
  if (email && pw) {
    const role = await db.role.findUniqueOrThrow({ where: { key: "SUPER_ADMIN" } });
    const existing = await db.user.findUnique({ where: { email } });
    if (!existing) {
      await db.user.create({
        data: { email, name: process.env.SUPERADMIN_NAME || "Super Admin", passwordHash: await bcrypt.hash(pw, 12), roleId: role.id },
      });
      console.log("✔ Super Admin created:", email);
    } else {
      await db.user.update({ where: { id: existing.id }, data: { roleId: role.id, isActive: true } });
      console.log("✔ Super Admin exists:", email);
    }
  }
  console.log(`✔ RBAC: ${ALL_PERMISSIONS.length} permissions, ${DEFAULT_ROLES.length} roles`);
}
