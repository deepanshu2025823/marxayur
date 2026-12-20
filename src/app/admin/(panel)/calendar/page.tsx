import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { CalendarView } from "@/components/calendar/CalendarView";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  const user = await requireUser("calendar.view");
  return <CalendarView user={user} sp={await searchParams} panel="admin" />;
}
