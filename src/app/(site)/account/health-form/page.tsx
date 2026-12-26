import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { customerScope, getCustomer } from "@/lib/customer-auth";
import { dateStr, fmtLongDate, fmtTime12 } from "@/lib/booking";
import { readIntake } from "@/lib/intake-server";
import { Icon } from "@/components/ui/Icon";
import { HealthForm } from "@/components/booking/HealthForm";
import { deleteHealthForm, saveHealthForm } from "../actions";

export const metadata: Metadata = {
  title: "Health Form | Marx Ayur",
  description: "Your confidential health form for your Marx Ayur treatment.",
  alternates: { canonical: "/account/health-form/" },
  robots: { index: false, follow: false },
};

export default async function HealthFormPage({ searchParams }: PageProps<"/account/health-form">) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref.toUpperCase().slice(0, 20) : "";
  const orderId = typeof sp.order === "string" ? Number(sp.order) : NaN;
  const c = await getCustomer();
  const order = c
    ? await db.bookingOrder.findFirst({
        where: { AND: [customerScope(c), { status: { not: "EXPIRED" } }, Number.isInteger(orderId) ? { id: orderId } : ref ? { bookings: { some: { reference: ref } } } : { id: -1 }] },
        select: { id: true, reference: true, location: { select: { name: true } }, bookings: { orderBy: { sessionNo: "asc" }, take: 1, select: { reference: true, date: true, time: true } }, customer: { select: { name: true } } },
      })
    : null;
  const intake = order ? await readIntake(order.id) : null;
  const first = order?.bookings[0];

  return (
    <section className="bg-cream pb-16 pt-10 sm:pt-14">
      <div className="container-x">
        <div className="mx-auto max-w-3xl">
          <p className="eyebrow">Before your visit</p>
          <h1 className="h-section mt-3">Your health form</h1>
          {!order ? (
            <div className="card mt-8 p-6 text-center sm:p-10">
              <Icon name="lock" className="text-4xl text-brand-600" />
              <p className="mt-3 font-semibold">Please sign in to fill in your health form.</p>
              <p className="mt-1 text-sm text-muted">Use your booking reference and the mobile number you booked with.</p>
              <Link href={`/account/${ref ? `?ref=${ref}` : ""}`} className="btn btn-primary mt-6">
                <Icon name="login" /> Sign in
              </Link>
            </div>
          ) : (
            <>
              <p className="lead mt-3">
                Hello {order.customer.name.split(/\s+/)[0]}, please answer these questions before your appointment{first ? ` on ${fmtLongDate(dateStr(first.date))} at ${fmtTime12(first.time)}` : ""} at {order.location.name}. It takes about 5 minutes and helps your practitioner plan a safe treatment.
              </p>
              {intake && (
                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">
                  <Icon name="check_circle" className="text-brand-700" /> You sent this form on {intake.updatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })}. Change anything that is no longer correct and send it again.
                </p>
              )}
              <div className="mt-8">
                <HealthForm orderId={order.id} reference={first?.reference ?? ""} initial={intake?.answers ?? {}} save={saveHealthForm} remove={deleteHealthForm} sent={intake ? intake.updatedAt.toISOString() : null} />
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
