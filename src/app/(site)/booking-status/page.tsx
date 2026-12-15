import type { Metadata } from "next";
import { StatusLookup } from "@/components/booking/StatusLookup";

export const metadata: Metadata = {
  title: "Check Booking Status | Marx Ayur",
  description: "Check the status of your Marx Ayur appointment using your booking reference and mobile number.",
  alternates: { canonical: "/booking-status/" },
  robots: { index: false, follow: true },
};

export default async function StatusPage({ searchParams }: PageProps<"/booking-status">) {
  const sp = await searchParams;
  const ref = Array.isArray(sp.ref) ? sp.ref[0] : sp.ref;
  return (
    <section className="bg-cream pb-16 pt-10 sm:pt-14">
      <div className="container-x">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <p className="eyebrow">Your booking</p>
          <h1 className="h-section mt-3">Check Booking Status</h1>
          <p className="lead mt-3">Enter the reference from your confirmation and the mobile number you booked with.</p>
        </div>
        <StatusLookup initialRef={ref ?? ""} />
      </div>
    </section>
  );
}
