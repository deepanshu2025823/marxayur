/* Instant loading screen for admin / doctor pages: a skeleton of the page, plus the brand spinner when enabled. */
export function PanelLoading({ logo, spinner }: { logo: string; spinner: boolean }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="relative">
      <span className="sr-only">Loading…</span>
      {spinner && (
        <div className="pointer-events-none sticky top-24 z-10 flex justify-center">
          <div className="absolute mt-24 grid place-items-center">
            <span className="absolute size-20 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-600 [animation-duration:900ms]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" width={56} height={56} className="size-14 rounded-full bg-white object-contain p-1 shadow-soft" />
          </div>
        </div>
      )}
      <div className="animate-pulse space-y-6 opacity-70">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-24 rounded-full bg-gray-200" />
            <div className="h-7 w-56 rounded-lg bg-gray-200" />
          </div>
          <div className="h-10 w-32 rounded-xl bg-gray-200" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white p-5 ring-1 ring-line">
              <div className="h-3 w-20 rounded-full bg-gray-200" />
              <div className="mt-4 h-7 w-16 rounded-lg bg-gray-200" />
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
          <div className="mb-5 h-10 w-full rounded-xl bg-gray-100" />
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-t border-line/70 py-4">
              <div className="size-9 shrink-0 rounded-full bg-gray-200" />
              <div className="h-3 flex-1 rounded-full bg-gray-200" />
              <div className="hidden h-3 w-24 rounded-full bg-gray-200 sm:block" />
              <div className="h-6 w-20 rounded-full bg-gray-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
