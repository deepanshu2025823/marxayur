import { userBranch } from "@/lib/rbac-admin";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { londonNow, money } from "@/lib/booking";
import { PageHeader } from "@/components/admin/ui";
import { NewBookingForm } from "@/components/booking/admin";
import { createManualBooking } from "../actions";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBookingPage() {
  const user = await requireUser("bookings.create");
  const [locations, services, doctors] = await Promise.all([
    db.location.findMany({ where: { isActive: true, ...(userBranch(user) ? { id: userBranch(user)! } : {}) }, select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
    db.service.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.user.findMany({ where: { isActive: true, role: { key: { in: ["DOCTOR", "STAFF"] } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="New booking" description="Create a booking on behalf of a customer. Availability rules still apply." back="/admin/bookings/" />
      <NewBookingForm
        action={createManualBooking}
        locations={locations}
        services={services.map((s) => ({ id: s.id, name: s.name, duration: s.durationMin, price: s.price != null ? money(s.price) : s.priceLabel || "POC" }))}
        doctors={doctors}
        today={londonNow().date}
        canAssign={can(user, "bookings.assign_doctor")}
        canConfirm={can(user, "bookings.confirm")}
      />
    </>
  );
}
