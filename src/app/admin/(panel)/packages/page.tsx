import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { userBranch } from "@/lib/rbac-admin";
import { caseVariants, money } from "@/lib/booking";
import { sessionsLeft, sessionsTotal } from "@/lib/orders";
import { Badge, Card, EmptyState, FilterBar, humanize, PageHeader, Pagination, parsePage, SearchInput, sp1, Table, Td, type Tone } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Packages & Sessions" };
const TONE: Record<string, Tone> = { ACTIVE: "green", CANCELLED: "red", CANCELLING: "amber" };

export default async function PackagesPage({ searchParams }: PageProps<"/admin/packages">) {
  const user = await requireUser("bookings.view");
  const sp = await searchParams;
  const q = sp1(sp, "q").trim();
  const all = sp1(sp, "show") === "all";
  const branch = userBranch(user);
  const and: Prisma.BookingOrderWhereInput[] = [{ status: { in: ["ACTIVE", "CANCELLING", "CANCELLED"] } }];
  if (branch) and.push({ locationId: branch });
  if (!all) and.push({ OR: [{ sessionsPaid: { gt: 1 } }, { sessionsFree: { gt: 0 } }] });
  if (q)
    and.push({
      OR: [
        { reference: { contains: q.toUpperCase() } },
        { promoCode: { contains: q.toUpperCase() } },
        { bookings: { some: { reference: { contains: q.toUpperCase() } } } },
        { customer: { mobile: { contains: q.replace(/\s/g, "") } } },
        ...caseVariants(q).map((v) => ({ customer: { name: { contains: v } } })),
      ],
    });
  const where = { AND: and };
  const { page, take, skip } = parsePage(sp, 25);
  const [rows, total] = await Promise.all([
    db.bookingOrder.findMany({
      where,
      include: { customer: { select: { name: true, mobile: true } }, location: { select: { shortName: true } }, bookings: { select: { status: true, sessionCredited: true, paymentStatus: true } } },
      orderBy: { createdAt: "desc" },
      take,
      skip,
    }),
    db.bookingOrder.count({ where }),
  ]);
  const showPay = can(user, "bookings.view_payment") || can(user, "payments.view");
  return (
    <>
      <PageHeader title="Packages & Sessions" icon="inventory_2" description="Treatments bought as several sessions: what is used, booked and still to schedule." />
      <FilterBar>
        <SearchInput defaultValue={q} placeholder="Name, mobile, reference or promo code" />
        <input type="hidden" name="show" value={all ? "all" : ""} />
        <Link href={all ? "/admin/packages/" : "/admin/packages/?show=all"} className={cn("inline-flex min-h-10 items-center rounded-xl px-3 text-sm ring-1", all ? "bg-brand-50 text-brand-800 ring-brand-200" : "text-muted ring-line hover:bg-gray-50")}>
          {all ? "Showing single sessions too" : "Show single sessions too"}
        </Link>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="inventory_2" title="No packages yet" text="When a customer buys more than one session, it appears here." />
        ) : (
          <Table head={["Package", "Customer", "Treatment", "Sessions", ...(showPay ? ["Price"] : []), "Status"]}>
            {rows.map((o) => {
              const done = o.bookings.filter((b) => b.status === "COMPLETED").length;
              const left = sessionsLeft(o);
              return (
                <tr key={o.id} className="hover:bg-gray-50">
                  <Td>
                    <Link href={`/admin/packages/${o.id}/`} className="font-mono font-semibold text-brand-700 hover:underline">
                      {o.reference}
                    </Link>
                    <span className="block text-xs text-muted">{o.createdAt.toLocaleDateString("en-GB", { timeZone: "Europe/London" })}</span>
                  </Td>
                  <Td>
                    {o.customer.name}
                    <span className="block text-xs text-muted">{o.customer.mobile}</span>
                  </Td>
                  <Td>
                    {o.serviceName}
                    <span className="block text-xs text-muted">{o.location.shortName}</span>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {done} of {sessionsTotal(o)} done
                    {left > 0 && <span className="block text-xs text-amber-800">{left} to schedule</span>}
                  </Td>
                  {showPay && (
                    <Td className="whitespace-nowrap">
                      {money(o.total)}
                      <span className="block text-xs text-muted">{humanize(o.bookings[0]?.paymentStatus ?? "UNPAID")}</span>
                    </Td>
                  )}
                  <Td>
                    <Badge tone={TONE[o.status] ?? "gray"}>{humanize(o.status)}</Badge>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/packages/" params={{ q, show: all ? "all" : "" }} />
      </Card>
    </>
  );
}
