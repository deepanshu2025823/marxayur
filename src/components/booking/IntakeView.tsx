import { Icon } from "@/components/ui/Icon";
import { intakeRows, type IntakeAnswers } from "@/lib/intake";

const fmt = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const WATCH = new Set(["conditions", "allergies", "medicines", "pregnancy"]);

/** Health form answers, for practitioners and Super Admins only. */
export function IntakeView({ answers, updatedAt }: { answers: IntakeAnswers; updatedAt: Date }) {
  const sections = intakeRows(answers);
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted">Sent by the client on {fmt(updatedAt)}. Confidential: do not copy into internal notes, emails or messages.</p>
      {sections.map((s) => (
        <div key={s.title}>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name={s.icon} className="text-base text-brand-600" /> {s.title}
          </h3>
          <dl className="divide-y divide-line rounded-xl border border-line">
            {s.rows.map((r) => {
              const flag = WATCH.has(r.key) && !/^(no|none|not applicable|none of these)\.?$/i.test(r.value.trim());
              return (
                <div key={r.key} className="grid gap-1 px-3 py-2 sm:grid-cols-[14rem_1fr] sm:gap-3">
                  <dt className="text-xs text-muted">{r.label}</dt>
                  <dd className={flag ? "whitespace-pre-line text-sm font-semibold text-red-800" : "whitespace-pre-line text-sm"}>{r.value}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </div>
  );
}

export function IntakeLocked({ sentAt }: { sentAt: Date | null }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-gray-50 p-3 text-sm text-muted">
      <Icon name="lock" className="text-base" />
      {sentAt ? `Health form received on ${fmt(sentAt)}. Only the treating practitioner and people allowed to see health details can open it.` : "The client has not sent their health form yet."}
    </p>
  );
}
