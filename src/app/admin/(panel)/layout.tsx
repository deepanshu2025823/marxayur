import type { Metadata } from "next";
import { requireUser, can, canAny } from "@/lib/auth";
import { db } from "@/lib/db";
import { ADMIN_BOTTOM, ADMIN_NAV } from "@/lib/admin-nav";
import { bookingScope } from "@/lib/rbac-admin";
import { robotoScope } from "@/lib/fonts";
import { AdminShell } from "@/components/admin/AdminShell";
import { getSetting } from "@/lib/settings";
import { IdleGuard } from "@/components/admin/IdleGuard";
import { IDLE_MINUTES } from "@/lib/idle";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Marx Ayur Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  const nav = ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canAny(user, Array.isArray(i.perm) ? i.perm : [i.perm])) })).filter((g) => g.items.length);
  const flat = nav.flatMap((g) => g.items);
  const bottom = ADMIN_BOTTOM.map((h) => flat.find((i) => i.href === h))
    .filter(Boolean)
    .slice(0, 3)
    .map((i) => ({ href: i!.href, label: i!.label.split(" ")[0]!, icon: i!.icon }));

  // Attention counts for the sidebar (only for modules the user can open).
  const [pending, cancels, newEnquiries, general] = await Promise.all([
    canAny(user, ["bookings.view", "bookings.view_own"]) ? db.booking.count({ where: { AND: [bookingScope(user), { status: "PENDING" }] } }) : 0,
    can(user, "bookings.cancel") ? db.cancelRequest.count({ where: { status: { in: ["PENDING", "PROCESSING"] }, booking: { is: bookingScope(user) } } }) : 0,
    can(user, "enquiries.view") ? db.enquiry.count({ where: { status: "NEW" } }) : 0,
    getSetting("general"),
  ]);
  const badges: Record<string, number> = {};
  if (pending) badges["/admin/bookings/"] = pending;
  if (cancels) badges["/admin/cancellations/"] = cancels;
  if (newEnquiries) badges["/admin/enquiries/"] = newEnquiries;

  return (
    <div className={robotoScope}>
      <IdleGuard minutes={IDLE_MINUTES} loginPath="/admin/login/" />
      <AdminShell
        nav={nav}
        bottom={bottom}
        badges={badges}
        canCreateBooking={can(user, "bookings.create")}
        preloader={general.adminPreloader !== false}
        user={{ name: user.name, email: user.email, roleName: user.roleName, avatar: user.avatar }}
      >
        {children}
      </AdminShell>
    </div>
  );
}
