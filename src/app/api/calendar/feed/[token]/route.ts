import { buildFeed, userForFeed } from "@/lib/calendar-feed";
import { publicUrl } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Private booking calendar feed (iCalendar), subscribed to from Google / Apple / Outlook.
 * /api/calendar/feed/<token>.ics            – everything the user may see
 * /api/calendar/feed/<token>.ics?clinic=2   – one clinic (Super Admin / Admin)
 */
export async function GET(req: Request, ctx: RouteContext<"/api/calendar/feed/[token]">) {
  const { token } = await ctx.params;
  const user = await userForFeed(token.replace(/\.ics$/i, ""));
  const notFound = () => new Response("Not found", { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
  if (!user) return notFound();
  const clinic = Number(new URL(req.url).searchParams.get("clinic")) || null;
  const base = publicUrl(req, "/").origin;
  const feed = await buildFeed(user, { clinicId: clinic, base });
  if (!feed) return notFound();
  return new Response(feed.ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="marx-ayur-bookings.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
