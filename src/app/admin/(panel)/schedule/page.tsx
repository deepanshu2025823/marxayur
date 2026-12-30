import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { dateStr, fmtLongDate, londonNow, toDbDate } from "@/lib/booking";
import { getDoctorOptions } from "@/lib/doctors";
import { Card, EmptyState, Field, Input, inputCls, PageHeader, Table, Td } from "@/components/admin/ui";
import { ActionForm, DeleteButton, SubmitButton } from "@/components/admin/client";
import { cn } from "@/lib/utils";
import { addBlock, deleteBlock, saveHours } from "./actions";

export const metadata: Metadata = { title: "Hours, Leave & Blocks" };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function SchedulePage({ searchParams }: PageProps<"/admin/schedule">) {
  const user = await requireUser("schedule.view");
  const sp = await searchParams;
  const locations = await db.location.findMany({ orderBy: { sortOrder: "asc" } });
  const locId = Number(sp.location) || locations[0]?.id;
  const manage = can(user, "schedule.manage");
  const [hours, blocks, doctors] = await Promise.all([
    locId ? db.workingHours.findMany({ where: { locationId: locId } }) : [],
    db.blockedSlot.findMany({ where: { date: { gte: toDbDate(londonNow().date) } }, include: { location: { select: { name: true } }, teamMember: { select: { name: true } } }, orderBy: [{ date: "asc" }, { startTime: "asc" }], take: 300 }),
    getDoctorOptions(),
  ]);
  const h = (d: number) => hours.find((x) => x.weekday === d) ?? { isOpen: true, openTime: "10:00", closeTime: "20:00", slotMinutes: 60, capacity: 2 };

  return (
    <>
      <PageHeader
        title="Hours, Leave & Blocks"
        icon="schedule"
        description="Clinic opening times, and blocked time: a whole clinic, or one doctor's leave or day off. Each doctor's regular working days are set in Doctors & Team. Lunch break, gap after each treatment and latest start times: Settings → Booking."
      />
      {locations.length === 0 ? (
        <Card>
          <EmptyState icon="location_off" title="No clinics yet" text="Add a clinic under Website → Clinics first." />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-5">
          <Card
            className="xl:col-span-3"
            title="Weekly working hours"
            actions={
              <div className="flex flex-wrap gap-1">
                {locations.map((l) => (
                  <Link key={l.id} href={`/admin/schedule/?location=${l.id}`} className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold", l.id === locId ? "bg-brand-600 text-white" : "bg-gray-100 text-muted hover:text-ink")}>
                    {l.shortName || l.name}
                  </Link>
                ))}
              </div>
            }
          >
            <ActionForm action={saveHours} key={locId}>
              <input type="hidden" name="locationId" value={locId} />
              <fieldset disabled={!manage}>
                <div className="space-y-2">
                  <div className="hidden grid-cols-[120px_1fr_1fr_1fr_1fr] gap-2 px-1 text-xs font-semibold uppercase text-muted md:grid">
                    <span>Day</span>
                    <span>Opens</span>
                    <span>Closes</span>
                    <span>Slot (min)</span>
                    <span>Capacity</span>
                  </div>
                  {ORDER.map((d) => {
                    const r = h(d);
                    return (
                      <div key={d} className="grid grid-cols-2 items-center gap-2 rounded-xl border border-line p-2 md:grid-cols-[120px_1fr_1fr_1fr_1fr] md:border-0 md:p-1">
                        <label className="col-span-2 flex items-center gap-2 text-sm font-semibold md:col-span-1">
                          <input type="checkbox" name={`isOpen_${d}`} defaultChecked={r.isOpen} className="size-4 accent-[var(--color-brand-600)]" />
                          {DAYS[d]}
                        </label>
                        <input type="time" name={`open_${d}`} defaultValue={r.openTime} className={inputCls} aria-label={`${DAYS[d]} opens`} />
                        <input type="time" name={`close_${d}`} defaultValue={r.closeTime} className={inputCls} aria-label={`${DAYS[d]} closes`} />
                        <input type="number" min={10} max={480} step={5} name={`slot_${d}`} defaultValue={r.slotMinutes} className={inputCls} aria-label={`${DAYS[d]} slot minutes`} />
                        <input type="number" min={1} max={100} name={`cap_${d}`} defaultValue={r.capacity} className={inputCls} aria-label={`${DAYS[d]} capacity`} />
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-muted">Capacity = most appointments at the same time (rooms). A slot also needs a doctor / therapist who is working and free. Unchecked days are closed.</p>
                {manage && <SubmitButton className="mt-4">Save hours</SubmitButton>}
              </fieldset>
            </ActionForm>
          </Card>

          <div className="space-y-6 xl:col-span-2">
            {manage && (
              <Card title="Block dates / times (leave, day off, closure)">
                <ActionForm action={addBlock} resetOnSuccess className="space-y-3">
                  <Field label="Who" name="who" hint="Choose a doctor for holidays or a day off: the clinic stays open.">
                    <select name="who" id="who" className={inputCls} defaultValue={`clinic:${locId}`}>
                      <option value="">All clinics</option>
                      <optgroup label="Clinic">
                        {locations.map((l) => (
                          <option key={l.id} value={`clinic:${l.id}`}>
                            {l.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Doctor / therapist">
                        {doctors.map((d) => (
                          <option key={d.id} value={`doctor:${d.id}`}>
                            {d.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="From date" name="date" required>
                      <Input type="date" name="date" min={londonNow().date} required />
                    </Field>
                    <Field label="To date" name="dateTo" hint="Optional">
                      <Input type="date" name="dateTo" min={londonNow().date} />
                    </Field>
                    <Field label="Start time" name="startTime" hint="Empty = whole day">
                      <Input type="time" name="startTime" />
                    </Field>
                    <Field label="End time" name="endTime">
                      <Input type="time" name="endTime" />
                    </Field>
                  </div>
                  <Field label="Reason" name="reason">
                    <Input name="reason" placeholder="e.g. Bank holiday, staff training" />
                  </Field>
                  <SubmitButton icon="block">Block time</SubmitButton>
                </ActionForm>
              </Card>
            )}
            <Card title="Upcoming blocked time" padded={false}>
              {blocks.length === 0 ? (
                <EmptyState icon="event_available" title="Nothing blocked" />
              ) : (
                <Table head={["Date", "Time", "Who", "Reason", ""]} className="[&_table]:min-w-0">
                  {blocks.map((b) => (
                    <tr key={b.id}>
                      <Td className="whitespace-nowrap">{fmtLongDate(dateStr(b.date))}</Td>
                      <Td className="whitespace-nowrap">{b.startTime ? `${b.startTime}–${b.endTime}` : "All day"}</Td>
                      <Td>{b.teamMember?.name ?? b.location?.name ?? "All clinics"}</Td>
                      <Td className="text-xs text-muted">{b.reason ?? "—"}</Td>
                      <Td>{manage && <DeleteButton action={deleteBlock} id={b.id} confirm="Remove this blocked time?" />}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
