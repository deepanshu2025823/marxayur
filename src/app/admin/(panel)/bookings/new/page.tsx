import { userBranch } from "@/lib/rbac-admin";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { isDateStr, londonNow } from "@/lib/booking";
import { getSetting } from "@/lib/settings";
import { getDoctorOptions } from "@/lib/doctors";
import { PageHeader } from "@/components/admin/ui";
import { NewBookingForm } from "@/components/booking/admin";
import { createManualBooking } from "../actions";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBookingPage({ searchParams }: PageProps<"/admin/bookings/new">) {
  const user = await requireUser("bookings.create");
  const sp = await searchParams;
  const today = londonNow().date;
  const date = typeof sp.date === "string" && isDateStr(sp.date) && sp.date >= today ? sp.date : today;
  const [locations, services, doctors, cfg] = await Promise.all([
    db.location.findMany({ where: { isActive: true, ...(userBranch(user) ? { id: userBranch(user)! } : {}) }, select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
    db.service.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    getDoctorOptions(user),
    getSetting("booking"),
  ]);
  return (
    <>
      <PageHeader title="New booking" description="Create a booking on behalf of a customer. Availability rules still apply." back="/admin/bookings/" />
      <NewBookingForm
        action={createManualBooking}
        locations={locations}
        services={services.map((s) => ({ id: s.id, name: s.name, duration: s.durationMin, price: s.price != null ? Number(s.price) : null }))}
        doctors={doctors}
        today={today}
        canConfirm={can(user, "bookings.confirm")}
        canPrice={can(user, "payments.edit")}
        maxSessions={cfg.maxSessions}
        initial={{
          date,
          time: typeof sp.time === "string" && /^\d{2}:\d{2}$/.test(sp.time) ? sp.time : "",
          locationId: locations.find((l) => l.id === Number(sp.location))?.id ?? null,
          practitionerId: doctors.find((d) => d.id === Number(sp.doctor))?.id ?? null,
        }}
      />
    </>
  );
}
