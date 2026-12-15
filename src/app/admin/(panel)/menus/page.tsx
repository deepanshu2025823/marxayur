import type { Metadata } from "next";
import Link from "next/link";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, sp1 } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { deleteMenuItem, moveMenuItem, toggleMenuItem } from "./actions";
import { MENUS } from "./constants";

export const metadata: Metadata = { title: "Menus" };

const LABELS: Record<string, { label: string; icon: string; hint: string }> = {
  header: { label: "Header", icon: "web_asset", hint: "Main navigation. Items can have one level of children (dropdown)." },
  footer: { label: "Footer", icon: "call_to_action", hint: "Quick links in the footer." },
  legal: { label: "Legal", icon: "gavel", hint: "Privacy / terms links in the footer bar." },
  bottom: { label: "Mobile bottom bar", icon: "smartphone", hint: "Bottom navigation on phones (4–5 items, icons required). Highlight = centre action button." },
};

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("menus.view");
  const sp = await searchParams;
  const menu = (MENUS as readonly string[]).includes(sp1(sp, "menu")) ? sp1(sp, "menu") : "header";
  const items = await db.menuItem.findMany({ where: { menu }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const top = items.filter((i) => !i.parentId);
  const kids = (id: number) => items.filter((i) => i.parentId === id);
  const edit = can(user, "menus.edit");
  const del = can(user, "menus.delete");
  const Row = ({ i, child }: { i: (typeof items)[number]; child?: boolean }) => (
    <li className={cn("flex items-center gap-3 px-4 py-3", child && "bg-gray-50/60 pl-12", !i.isActive && "opacity-60")}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">{i.icon ? <Icon name={i.icon} /> : <Icon name={child ? "subdirectory_arrow_right" : "link"} className="text-gray-400" />}</span>
      <div className="min-w-0 flex-1">
        <Link href={`/admin/menus/${i.id}/`} className="font-semibold hover:text-brand-700">{i.label}</Link>
        {i.highlight && <Badge tone="amber" className="ml-2">Highlight</Badge>}
        {i.newTab && <Badge className="ml-2">New tab</Badge>}
        <p className="truncate text-xs text-muted">{i.href}{i.subtitle && ` · ${i.subtitle}`}</p>
      </div>
      <RowActions id={i.id} editHref={`/admin/menus/${i.id}/`} move={edit ? moveMenuItem : undefined} toggle={edit ? toggleMenuItem : undefined} active={i.isActive} remove={del ? deleteMenuItem : undefined} />
    </li>
  );
  return (
    <>
      <PageHeader title="Menus & navigation" icon="menu_open" actions={can(user, "menus.create") && <LinkBtn href={`/admin/menus/new/?menu=${menu}`} icon="add">Add item</LinkBtn>} />
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {MENUS.map((m) => (
          <Link key={m} href={`/admin/menus/?menu=${m}`} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold", m === menu ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:text-ink")}>
            <Icon name={LABELS[m].icon} className="text-lg" /> {LABELS[m].label}
          </Link>
        ))}
      </div>
      <p className="mb-3 text-sm text-muted">{LABELS[menu].hint}</p>
      <Card padded={false}>
        {top.length === 0 ? (
          <EmptyState icon="menu" title="This menu is empty" />
        ) : (
          <ul className="divide-y divide-line">
            {top.map((i) => (
              <li key={i.id}>
                <ul className="divide-y divide-line">
                  <Row i={i} />
                  {kids(i.id).map((c) => (
                    <Row key={c.id} i={c} child />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
