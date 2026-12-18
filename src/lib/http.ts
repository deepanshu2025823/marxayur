import { NextResponse } from "next/server";

/**
 * Absolute URL on the address the visitor actually used.
 * Behind nginx, `req.url` is the internal address (http://localhost:4310), so redirects built
 * from it send people to localhost. Use the forwarded host/proto instead, falling back to
 * NEXT_PUBLIC_SITE_URL.
 */
export function publicUrl(req: Request, path: string) {
  const h = req.headers;
  const host = (h.get("x-forwarded-host") || h.get("host") || "").split(",")[0]!.trim();
  const internal = !host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(host);
  if (!internal) {
    const proto = (h.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")).split(",")[0]!.trim();
    return new URL(path, `${proto}://${host}`);
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return new URL(path, site || req.url);
}

/** 303 redirect to a path on the public site address. */
export function redirectTo(req: Request, path: string) {
  return NextResponse.redirect(publicUrl(req, path), { status: 303 });
}
