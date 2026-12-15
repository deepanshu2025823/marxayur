import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" className="border-b border-line bg-white">
      <ol className="container-x no-scrollbar flex items-center gap-1 overflow-x-auto py-2.5 text-xs font-medium text-muted">
        {items.map((b, i) => (
          <li key={b.path} className="flex shrink-0 items-center gap-1">
            {i > 0 && <Icon name="chevron_right" className="text-base text-gray-300" />}
            {i === items.length - 1 ? (
              <span aria-current="page" className="text-ink">{b.name}</span>
            ) : (
              <Link href={b.path} className="inline-flex min-h-8 items-center gap-1 hover:text-brand-700">
                {i === 0 && <Icon name="home" className="text-base" />}
                {b.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function JsonLd({ data }: { data: unknown[] }) {
  return (
    <>
      {data.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(d).replace(/</g, "\\u003c") }} />
      ))}
    </>
  );
}
