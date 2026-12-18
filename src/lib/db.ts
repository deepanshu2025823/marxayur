import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaWarm?: boolean };

/** Pool settings: a few warm connections, since opening a new TLS connection to the database is slow. */
function datasourceUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  const extra: string[] = [];
  if (!/[?&]connection_limit=/.test(url)) extra.push("connection_limit=8");
  if (!/[?&]pool_timeout=/.test(url)) extra.push("pool_timeout=30");
  if (!extra.length) return url;
  return url + (url.includes("?") ? "&" : "?") + extra.join("&");
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({ datasourceUrl: datasourceUrl(), log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });

globalForPrisma.prisma = db;

/*
 * Keep-warm: in production, open several pooled connections at start-up and ping them every
 * two minutes, so visitors never wait for a fresh connection after the site has been idle.
 */
const WARM = 4;
if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" && !globalForPrisma.prismaWarm) {
  globalForPrisma.prismaWarm = true;
  const ping = () => Promise.allSettled(Array.from({ length: WARM }, () => db.$queryRaw`SELECT 1`)).catch(() => {});
  setTimeout(ping, 1_000).unref?.();
  setInterval(ping, 120_000).unref?.();
}
