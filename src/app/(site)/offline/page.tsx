import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = { title: "You're offline", robots: { index: false, follow: false } };

export default function Offline() {
  return (
    <section className="container-x grid min-h-[60vh] place-items-center py-16 text-center">
      <div>
        <Icon name="wifi_off" className="text-6xl text-brand-600" />
        <h1 className="mt-4 font-display text-3xl font-bold">You&apos;re offline</h1>
        <p className="lead mt-2">Check your connection and try again.</p>
        <Link href="/" className="btn btn-primary mt-6">
          Try again
        </Link>
      </div>
    </section>
  );
}
