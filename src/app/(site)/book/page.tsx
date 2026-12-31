import type { Metadata } from "next";
import Link from "next/link";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = {
  title: "Book an Ayurvedic Appointment Online | Marx Ayur",
  description: "Book your Ayurvedic treatment or consultation online at Marx Ayur clinics in Walsall, Northampton and Southall, London. Choose a clinic, therapy and time in minutes.",
  alternates: { canonical: "/book/" },
  robots: { index: true, follow: true },
};

export default async function BookPage({ searchParams }: PageProps<"/book">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    <section className="bg-cream pb-16 pt-10 sm:pt-14">
      <div className="container-x">
        <div className="mb-8 max-w-2xl">
          <p className="mb-6 flex w-fit max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl bg-white px-4 py-2.5 text-sm text-ink shadow-soft ring-1 ring-line sm:text-[15px]">
            <Icon name="account_circle" className="text-lg text-brand-600" />
            Already a customer?
            <Link href="/account/" className="font-bold text-brand-600 underline decoration-2 underline-offset-2 hover:text-brand-700">
              Click here
            </Link>
            to login
          </p>
          <p className="eyebrow">Online booking</p>
          <h1 className="h-section mt-3">Book Your Appointment</h1>
          <p className="lead mt-3">Choose your clinic, treatment, doctor and a convenient time.</p>
        </div>
        <BookingWizard
          initialService={one(sp.service)}
          initialLocation={one(sp.location)}
          unfinished={sp.payment === "cancelled" || sp.payment === "expired" ? { state: String(sp.payment), order: one(sp.order), token: one(sp.t) } : undefined}
        />
      </div>
    </section>
  );
}
