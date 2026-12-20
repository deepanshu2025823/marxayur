import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { dateStr } from "@/lib/booking";
import { PageHeader } from "@/components/admin/ui";
import { savePromo } from "../actions";
import { PromoForm } from "./PromoForm";

export const metadata: Metadata = { title: "Promo code" };

export default async function PromoPage({ params }: PageProps<"/admin/promos/[id]">) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "promos.create" : "promos.view");
  const [p, services] = await Promise.all([
    isNew ? null : db.promoCode.findUnique({ where: { id: Number(id) || 0 } }),
    db.service.findMany({ where: { isActive: true }, select: { id: true, name: true, subtitle: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  if (!isNew && !p) notFound();
  return (
    <>
      <PageHeader back="/admin/promos/" title={isNew ? "New promo code" : p!.code} />
      <PromoForm
        action={savePromo}
        services={services}
        canSave={can(user, isNew ? "promos.create" : "promos.edit")}
        initial={
          p && {
            ...p,
            value: Number(p.value),
            startsOn: p.startsOn ? dateStr(p.startsOn) : "",
            endsOn: p.endsOn ? dateStr(p.endsOn) : "",
            serviceIds: Array.isArray(p.serviceIds) ? (p.serviceIds as number[]) : [],
          }
        }
      />
    </>
  );
}
