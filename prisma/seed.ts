/**
 * Seed runner:  npx prisma db seed   (or: npm run db:seed)
 * Idempotent — safe to run multiple times. Content modules live in prisma/seed/content/.
 */
import { PrismaClient } from "@prisma/client";
import { seedRbac } from "./seed/rbac";

const db = new PrismaClient();

async function main() {
  await seedRbac(db);
  const only = process.env.SEED_ONLY; // e.g. SEED_ONLY=rbac
  if (only === "rbac") return;
  try {
    const content = await import("./seed/content/index");
    await content.seedContent(db);
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_MODULE_NOT_FOUND" || String(e).includes("Cannot find module")) {
      console.log("ℹ No content seed yet");
    } else throw e;
  }
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
