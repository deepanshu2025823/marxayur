import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/*
 * Application-level encryption for health and other sensitive text (UK GDPR Art. 9 / Art. 32).
 * AES-256-GCM with the key in DATA_ENCRYPTION_KEY (32 bytes, base64). Stored as "enc:v1:<iv>:<tag>:<data>".
 * Text written before encryption was added has no prefix and is returned as it is.
 * Losing the key means losing the encrypted notes: keep a copy of it somewhere safe.
 */
const PREFIX = "enc:v1:";

function key() {
  const k = process.env.DATA_ENCRYPTION_KEY;
  if (!k) throw new Error("DATA_ENCRYPTION_KEY is not set");
  const buf = Buffer.from(k, "base64");
  if (buf.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes (base64)");
  return buf;
}

export function encrypt(text: string | null | undefined): string | null {
  if (text == null || text === "") return text ?? null;
  if (text.startsWith(PREFIX)) return text;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}

export function decrypt(value: string | null | undefined): string | null {
  if (value == null || value === "") return value ?? null;
  if (!value.startsWith(PREFIX)) return value;
  try {
    const [iv, tag, data] = value.slice(PREFIX.length).split(":").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return "[could not decrypt]";
  }
}

export const isEncrypted = (v: string | null | undefined) => !!v && v.startsWith(PREFIX);
