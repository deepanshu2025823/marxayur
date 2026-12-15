import type { Metadata } from "next";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, Field, FilterBar, inputCls, PageHeader, Pagination, parsePage, SearchInput, sp1, Table, Td } from "@/components/admin/ui";
import { auditWhere } from "./query";

export const metadata: Metadata = { title: "Audit Log" };

const tone = (a: string) => (a.startsWith("permission") || a.startsWith("user.role") ? "purple" : a.includes("delete") ? "red" : a.startsWith("booking") ? "blue" : a.startsWith("payment") ? "green" : a.startsWith("auth") ? "gray" : "teal");

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const user = await requireUser("audit.view");
  const raw = await searchParams;
  const sp = { q: sp1(raw, "q"), action: sp1(raw, "action"), entity: sp1(raw, "entity"), user: sp1(raw, "user"), from: sp1(raw, "from"), to: sp1(raw, "to") };
  const where = auditWhere(sp);
  const { page, take, skip } = parsePage(raw, 40);
  const [rows, total, users, entities] = await Promise.all([
    db.auditLog.findMany({ where, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take, skip }),
    db.auditLog.count({ where }),
    db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.auditLog.findMany({ distinct: ["entity"], select: { entity: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="Audit Log"
        icon="history"
        description={`${total} entries · sensitive actions, permission changes, exports and access changes`}
        actions={
          can(user, "audit.export") && (
            <a href={`/admin/audit/export/?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][])}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-gray-50">
              <span className="mi">download</span> Export
            </a>
          )
        }
      />
      <FilterBar action="/admin/audit/">
        <SearchInput defaultValue={sp.q} placeholder="Search summary or ID" />
        <Field label="Action" className="sm:w-44">
          <select name="action" defaultValue={sp.action} className={inputCls} aria-label="Action">
            <option value="">All</option>
            {["auth", "booking", "payment", "permission", "user", "role", "customer", "service", "schedule", "notification", "report"].map((a) => (
              <option key={a} value={a}>
                {a}.*
              </option>
            ))}
          </select>
        </Field>
        <Field label="Entity" className="sm:w-40">
          <select name="entity" defaultValue={sp.entity} className={inputCls} aria-label="Entity">
            <option value="">All</option>
            {entities.map((e) => (
              <option key={e.entity}>{e.entity}</option>
            ))}
          </select>
        </Field>
        <Field label="User" className="sm:w-44">
          <select name="user" defaultValue={sp.user} className={inputCls} aria-label="User">
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From" className="sm:w-40">
          <input type="date" name="from" defaultValue={sp.from} className={inputCls} aria-label="From" />
        </Field>
        <Field label="To" className="sm:w-40">
          <input type="date" name="to" defaultValue={sp.to} className={inputCls} aria-label="To" />
        </Field>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="history" title="No entries" />
        ) : (
          <>
            <Table head={["When", "User", "Action", "Summary", "Changes", "IP"]}>
              {rows.map((a) => (
                <tr key={a.id} className="align-top">
                  <Td className="whitespace-nowrap text-xs">{a.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}</Td>
                  <Td className="whitespace-nowrap">{a.user?.name ?? <span className="text-muted">System / public</span>}</Td>
                  <Td>
                    <Badge tone={tone(a.action)}>{a.action}</Badge>
                    <span className="mt-1 block text-xs text-muted">
                      {a.entity}
                      {a.entityId ? ` #${a.entityId}` : ""}
                    </span>
                  </Td>
                  <Td className="max-w-md">{a.summary}</Td>
                  <Td>
                    {(a.before != null || a.after != null) && (
                      <details className="text-xs">
                        <summary className="cursor-pointer font-semibold text-brand-700">View</summary>
                        <div className="mt-2 grid max-w-xl gap-2 sm:grid-cols-2">
                          <pre className="max-h-48 overflow-auto rounded-lg bg-red-50 p-2 text-[11px]">{JSON.stringify(a.before, null, 1)}</pre>
                          <pre className="max-h-48 overflow-auto rounded-lg bg-brand-50 p-2 text-[11px]">{JSON.stringify(a.after, null, 1)}</pre>
                        </div>
                      </details>
                    )}
                  </Td>
                  <Td className="text-xs text-muted">{a.ip ?? ""}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/audit/" params={sp} />
          </>
        )}
      </Card>
    </>
  );
}
