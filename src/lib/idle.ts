import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Staff sessions end after a period without activity (shared clinic computers / tablets).
 * "ma_seen" holds the time of the last request, signed together with the session token so it can't be faked or reused.
 */
export const SEEN_COOKIE = "ma_seen";
export const IDLE_MINUTES = Number(process.env.STAFF_IDLE_MINUTES) || 30;

const sig = (ts: number, token: string) => createHmac("sha256", process.env.AUTH_SECRET || "").update(`${ts}.${token}`).digest("hex");

export const signSeen = (token: string, ts = Date.now()) => `${ts}.${sig(ts, token)}`;

/** True when the last activity is recent enough for this session token. */
export function seenIsFresh(value: string | undefined, token: string | undefined, now = Date.now()) {
  if (!value || !token) return false;
  const [tsRaw, mac] = value.split(".");
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || !mac) return false;
  const want = Buffer.from(sig(ts, token));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  return now - ts <= IDLE_MINUTES * 60_000 && ts <= now + 60_000;
}
