import { NextResponse, type NextRequest } from "next/server";

/** Cheap gate: unauthenticated visitors to /admin or /doctor are sent to login.
 *  Real authorisation (role/permission) is enforced server-side on every page, action and API. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublicAuth = /^\/(admin|doctor)\/(login|forgot-password|reset-password)\/?/.test(pathname);
  if (!isPublicAuth && !req.cookies.has("ma_session")) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.startsWith("/doctor") ? "/doctor/login/" : "/admin/login/";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/admin/:path*", "/doctor/:path*"] };
