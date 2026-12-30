import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, LinkBtn, PageHeader } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { RowActions } from "@/components/admin/cms/RowActions";
import { Icon } from "@/components/ui/Icon";
import { deleteLocation, moveLocation, toggleLocation, toggleLocationBooking } from "./actions";

export const metadata: Metadata = { title: "Clinics" };

export default async function Page() {
  const user = await requireUser("locations.view");
  const rows = await db.location.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { _count: { select: { team: true, bookings: true } } } });
  const edit = can(user, "locations.edit");
  return (
    <>
      <PageHeader title="Clinics" icon="location_on" description="Branch details used across the site, footer, contact page and booking." actions={can(user, "locations.create") && <LinkBtn href="/admin/locations/new/" icon="add">Add clinic</LinkBtn>} />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="location_on" title="No clinics yet" />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <Card key={r.id} className={r.isActive ? "" : "opacity-70"}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link href={`/admin/locations/${r.id}/`} className="text-base font-semibold hover:text-brand-700">{r.name}</Link>
                  <p className="text-xs text-muted">{r.shortName}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                  {r.bookingEnabled ? <Badge tone="green">Online booking on</Badge> : <Badge>Online booking off</Badge>}
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-muted">
                <li className="flex gap-2"><Icon name="place" className="text-brand-600" />{r.address}</li>
                {r.landline && <li className="flex gap-2"><Icon name="call" className="text-brand-600" />{r.landline}{r.mobile && ` · ${r.mobile}`}</li>}
                {r.hoursText && <li className="flex gap-2"><Icon name="schedule" className="text-brand-600" />{r.hoursText}</li>}
              </ul>
              {r.bookingNote && <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-xs text-ink">Booking note: {r.bookingNote}</p>}
              {edit && (
                <div className="mt-3">
                  <ActionButton action={toggleLocationBooking} fields={{ id: r.id }} icon={r.bookingEnabled ? "event_busy" : "event_available"} confirm={r.bookingEnabled ? `Remove ${r.name} from the online booking form?` : `Show ${r.name} on the online booking form again?`}>
                    {r.bookingEnabled ? "Turn off online booking" : "Turn on online booking"}
                  </ActionButton>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                <span className="text-xs text-muted">{r._count.team} team · {r._count.bookings} bookings</span>
                <RowActions id={r.id} editHref={`/admin/locations/${r.id}/`} move={edit ? moveLocation : undefined} toggle={edit ? toggleLocation : undefined} active={r.isActive} remove={can(user, "locations.delete") ? deleteLocation : undefined} viewHref={r.pageHref ?? undefined} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
