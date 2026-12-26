import { NextResponse, type NextRequest } from "next/server";
import { IDLE_MINUTES, SEEN_COOKIE, seenIsFresh, signSeen } from "@/lib/idle";

const SESSION = "ma_session";
const secure = process.env.NODE_ENV === "production";

/** Cheap gate in front of /admin, /doctor and the admin API:
 *  - visitors without a session are sent to sign in;
 *  - a session idle for longer than IDLE_MINUTES is ended (shared clinic computers);
 *  - every other request refreshes the "last seen" time.
 *  Real authorisation (role/permission) is still enforced server-side on every page, action and API. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isPublicAuth = /^\/(admin|doctor)\/(login|forgot-password|reset-password)\/?/.test(pathname);
  const session = req.cookies.get(SESSION)?.value;
  const loginUrl = (timeout: boolean) => {
    const url = req.nextUrl.clone();
    url.pathname = pathname.startsWith("/doctor") ? "/doctor/login/" : "/admin/login/";
    url.search = `?next=${encodeURIComponent(pathname)}${timeout ? "&timeout=1" : ""}`;
    return url;
  };

  if (isPublicAuth) return tag(NextResponse.next());

  if (!session) {
    if (isApi) return NextResponse.next(); // the route itself answers 401
    return NextResponse.redirect(loginUrl(false));
  }

  if (!seenIsFresh(req.cookies.get(SEEN_COOKIE)?.value, session)) {
    const res = isApi ? NextResponse.json({ error: `Signed out after ${IDLE_MINUTES} minutes without activity.` }, { status: 401 }) : NextResponse.redirect(loginUrl(true));
    res.cookies.delete(SESSION);
    res.cookies.delete(SEEN_COOKIE);
    return res;
  }

  const res = tag(NextResponse.next());
  res.cookies.set(SEEN_COOKIE, signSeen(session), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  return res;
}

function tag(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/admin/:path*", "/doctor/:path*", "/api/admin/:path*"] };
