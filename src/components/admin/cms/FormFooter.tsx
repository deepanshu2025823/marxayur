import Link from "next/link";
import { SubmitButton } from "../client";

/** Sticky save bar for editor forms. */
export function FormFooter({ cancelHref, canSave = true, label = "Save changes" }: { cancelHref: string; canSave?: boolean; label?: string }) {
  return (
    <div className="sticky bottom-16 z-20 -mx-4 mt-6 flex items-center justify-end gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:-mx-8 lg:px-8">
      <Link href={cancelHref} className="inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-semibold text-muted hover:bg-gray-100">
        Cancel
      </Link>
      {canSave ? <SubmitButton>{label}</SubmitButton> : <span className="text-sm text-muted">Read-only — you don’t have edit permission.</span>}
    </div>
  );
}
