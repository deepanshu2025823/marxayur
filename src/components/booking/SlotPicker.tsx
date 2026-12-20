"use client";

import { useEffect, useState } from "react";
import { Field, inputCls } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

export type DoctorOpt = { id: number; name: string; gender: string | null; locationId: number | null };
type Slot = { time: string; available: boolean; remaining: number; reason?: string; doctorIds: number[] };

const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/**
 * Practitioner, date and live time slots. Writes the inputs `practitionerId`, `date` and `time`.
 * Only practitioners of the patient's gender at the chosen clinic are offered.
 */
export function SlotPicker({
  locationId,
  serviceId,
  excludeBookingId,
  gender,
  doctors,
  defaultDoctor,
  defaultDate,
  defaultTime,
  today,
  showPlaces = true,
}: {
  locationId: number | null;
  serviceId?: number | null;
  excludeBookingId?: number;
  gender?: string | null;
  doctors: DoctorOpt[];
  defaultDoctor?: number | null;
  defaultDate: string;
  defaultTime?: string;
  today: string;
  showPlaces?: boolean;
}) {
  const [date, setDate] = useState(defaultDate);
  const [picked, setPicked] = useState<number | null>(defaultDoctor ?? null);
  const list = doctors.filter((d) => d.locationId === locationId && (!gender || d.gender === gender));
  const doctor = picked && list.some((d) => d.id === picked) ? picked : null;
  const key = `${locationId}|${serviceId ?? ""}|${date}|${excludeBookingId ?? ""}|${gender ?? ""}|${doctor ?? ""}`;
  const [pick, setPick] = useState({ key: "", time: defaultTime ?? "" });
  const time = pick.key === key || pick.key === "" ? pick.time : "";
  const [data, setData] = useState<{ key: string; slots: Slot[]; closed: string }>({ key: "", slots: [], closed: "" });
  const loading = !!locationId && !!date && data.key !== key;
  const chosen = data.slots.find((s) => s.time === time && s.available);

  useEffect(() => {
    if (!locationId || !date) return;
    let alive = true;
    const q = new URLSearchParams({ location: String(locationId), date });
    if (serviceId) q.set("service", String(serviceId));
    if (excludeBookingId) q.set("exclude", String(excludeBookingId));
    if (gender) q.set("gender", gender);
    if (doctor) q.set("doctor", String(doctor));
    fetch(`/api/booking/slots/?${q}`)
      .then((r) => r.json())
      .then((j) => alive && setData({ key, slots: j.slots ?? [], closed: j.open ? "" : j.closedReason || "Closed" }))
      .catch(() => alive && setData({ key, slots: [], closed: "Couldn't load availability" }));
    return () => {
      alive = false;
    };
  }, [key, locationId, serviceId, date, excludeBookingId, gender, doctor]);

  return (
    <div className="space-y-3">
      <input type="hidden" name="time" value={!loading && chosen ? time : ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Doctor / therapist" name="practitionerId">
          <select name="practitionerId" id="practitionerId" value={doctor ?? ""} onChange={(e) => setPicked(Number(e.target.value) || null)} className={inputCls}>
            <option value="">Any available</option>
            {list.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" name="date" required>
          <input type="date" name="date" id="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} required />
        </Field>
      </div>
      <div aria-live="polite">
        <p className="mb-1.5 text-sm font-medium">
          Time <span className="text-red-600">*</span>
        </p>
        {!locationId ? (
          <p className="text-sm text-muted">Choose a clinic first.</p>
        ) : loading ? (
          <p className="text-sm text-muted">Loading available times…</p>
        ) : data.closed ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{data.closed}</p>
        ) : !data.slots.some((s) => s.available) ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">No times left on this day. Please choose another date.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {data.slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  disabled={!s.available}
                  aria-pressed={time === s.time && s.available}
                  onClick={() => setPick({ key, time: s.time })}
                  className={cn(
                    "min-h-11 rounded-lg border px-2 py-1.5 text-xs font-semibold",
                    !s.available ? "cursor-not-allowed border-transparent bg-gray-100 text-gray-500 line-through" : time === s.time ? "border-brand-600 bg-brand-600 text-white" : "border-line hover:bg-brand-50",
                  )}
                >
                  {t12(s.time)}
                  {showPlaces && s.available && <span className="block text-[11px] font-normal opacity-80">{s.remaining} left</span>}
                </button>
              ))}
            </div>
            {chosen && !doctor && chosen.doctorIds.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                Free at {t12(chosen.time)}: {chosen.doctorIds.map((id) => doctors.find((d) => d.id === id)?.name).filter(Boolean).join(", ")}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
