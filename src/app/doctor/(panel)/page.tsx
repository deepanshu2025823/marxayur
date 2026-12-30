import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { CalendarView } from "@/components/calendar/CalendarView";
import { CalendarFeedCard } from "@/components/calendar/CalendarFeedCard";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = { title: "My calendar" };

export default async function DoctorHome({ searchParams }: PageProps<"/doctor">) {
  const user = (await getCurrentUser())!;
  const [sp, profile] = await Promise.all([searchParams, db.teamMember.findUnique({ where: { userId: user.id }, select: { id: true } })]);
  return (
    <>
      {!profile && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <Icon name="info" /> Your login isn&apos;t linked to a team profile yet, so no appointments can be shown. Please ask the clinic admin to link it.
        </p>
      )}
      <CalendarView user={user} sp={sp} panel="doctor" />
      <p className="mt-4 text-sm">
        <Link href="/doctor/list/" className="inline-flex min-h-10 items-center gap-1 font-medium text-brand-700 hover:underline">
          <Icon name="list" /> See all my appointments as a list
        </Link>
      </p>
      <div className="mt-6">
        <CalendarFeedCard userId={user.id} />
      </div>
    </>
  );
}
