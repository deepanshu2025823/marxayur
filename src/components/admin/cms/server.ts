import "server-only";
import { db } from "@/lib/db";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SortModel = "speciality" | "teamMember" | "location" | "testimonial" | "galleryImage" | "category" | "menuItem";

/** Swap a row with its neighbour by sortOrder (normalises order to 0..n). */
export async function moveRow(model: SortModel, id: number, dir: "up" | "down", where: Record<string, unknown> = {}) {
  const d = (db as any)[model];
  const rows: { id: number }[] = await d.findMany({ where, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } });
  const i = rows.findIndex((r) => r.id === id);
  const j = i + (dir === "up" ? -1 : 1);
  if (i < 0 || j < 0 || j >= rows.length) return false;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await db.$transaction(rows.map((r, idx) => d.update({ where: { id: r.id }, data: { sortOrder: idx } })));
  return true;
}

export async function nextSortOrder(model: SortModel, where: Record<string, unknown> = {}) {
  const d = (db as any)[model];
  const last = await d.findFirst({ where, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  return (last?.sortOrder ?? -1) + 1;
}

export function toCsv(rows: Record<string, unknown>[], cols: string[]) {
  const esc = (v: unknown) => {
    const s = v instanceof Date ? v.toISOString() : v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n");
}

export function jsonArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

import { AuthError, can, type SessionUser } from "@/lib/auth";
/** Throw unless the user holds `perm`. */
export function need(user: SessionUser, perm: string) {
  if (!can(user, perm)) throw new AuthError("You do not have permission to perform this action.");
}
export const canSeo = (u: SessionUser) => can(u, "seo.edit");
