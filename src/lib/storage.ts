import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon", "application/pdf"]);
export const MAX_UPLOAD = 8 * 1024 * 1024;

/**
 * Stores an uploaded file and returns its public URL.
 * - If BLOB_READ_WRITE_TOKEN is set → Vercel Blob (serverless hosting).
 * - Otherwise → local disk under /public/uploads (VPS / Node hosting).
 */
export async function storeFile(file: File, folder = "general"): Promise<{ url: string; filename: string }> {
  if (!ALLOWED.has(file.type)) throw new Error(`File type not allowed: ${file.type || "unknown"}`);
  if (file.size > MAX_UPLOAD) throw new Error("File is larger than 8 MB");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const base = file.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "file";
  const safeFolder = folder.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "general";
  const d = new Date();
  const rel = `${safeFolder}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${base}-${crypto.randomBytes(3).toString("hex")}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import(/* webpackIgnore: true */ "@vercel/blob" as string).catch(() => {
      throw new Error("Install @vercel/blob to use Blob storage");
    });
    const blob = await put(`uploads/${rel}`, buf, { access: "public", contentType: file.type });
    return { url: blob.url as string, filename: file.name };
  }
  const abs = path.join(process.cwd(), "public", "uploads", rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { url: `/uploads/${rel}`, filename: file.name };
}
