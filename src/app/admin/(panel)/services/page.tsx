import { Icon } from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { money } from "@/lib/booking";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, Table, Td } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { deleteService, moveService, toggleService } from "./actions";

export const metadata: Metadata = { title: "Services & Pricing" };

export default async function ServicesPage() {
  const user = await requireUser("services.view");
  const rows = await db.service.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { _count: { select: { bookings: true } } } });
  const edit = can(user, "services.edit");
  return (
    <>
      <PageHeader
        title="Services & Pricing"
        icon="spa"
        description="Treatments shown on the website and available for booking"
        actions={can(user, "services.create") && <LinkBtn href="/admin/services/new/" icon="add">Add service</LinkBtn>}
      />
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="spa" title="No services yet" />
        ) : (
          <Table head={["", "Service", "Category", "Duration", "Price", "Flags", "Bookings", ""]}>
            {rows.map((s, i) => (
              <tr key={s.id} className={s.isActive ? "hover:bg-gray-50" : "bg-gray-50/60 opacity-70"}>
                <Td className="w-16">
                  {s.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.image} alt="" className="size-11 rounded-lg object-cover" />
                  ) : (
                    <span className="grid size-11 place-items-center rounded-lg bg-brand-50 text-brand-600">
                      <span className="mi">spa</span>
                    </span>
                  )}
                </Td>
                <Td>
                  <Link href={`/admin/services/${s.id}/`} className="font-semibold text-brand-700 hover:underline">
                    {s.name}
                  </Link>
                  {s.subtitle && <span className="block text-xs text-muted">{s.subtitle}</span>}
                </Td>
                <Td className="text-xs">{s.category}</Td>
                <Td className="whitespace-nowrap">{s.durationLabel || `${s.durationMin} min`}</Td>
                <Td className="whitespace-nowrap font-semibold">{s.price != null ? money(s.price) : <span className="inline-flex items-center gap-1 text-sm text-amber-800"><Icon name="warning" className="text-base" /> Price missing: not bookable online</span>}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={s.isActive ? "green" : "gray"}>{s.isActive ? "Active" : "Inactive"}</Badge>
                    {s.isFeatured && <Badge tone="amber">Signature</Badge>}
                    {s.isBookable && <Badge tone="blue">Bookable</Badge>}
                    {s.showOnHome && <Badge tone="teal">Home</Badge>}
                  </div>
                </Td>
                <Td>{s._count.bookings}</Td>
                <Td>
                  <div className="flex items-center justify-end gap-1">
                    {edit && (
                      <>
                        <ActionButton action={moveService} fields={{ id: s.id, dir: "up" }} icon="arrow_upward" variant="ghost" title="Move up" className={i === 0 ? "invisible" : ""} />
                        <ActionButton action={moveService} fields={{ id: s.id, dir: "down" }} icon="arrow_downward" variant="ghost" title="Move down" className={i === rows.length - 1 ? "invisible" : ""} />
                        <ActionButton action={toggleService} fields={{ id: s.id }} icon={s.isActive ? "visibility_off" : "visibility"} variant="ghost" title={s.isActive ? "Deactivate" : "Activate"} />
                      </>
                    )}
                    {can(user, "services.delete") && <DeleteButton action={deleteService} id={s.id} />}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
