import { EmptyState, LinkBtn } from "@/components/admin/ui";

export default function Forbidden() {
  return (
    <div className="rounded-2xl border border-line bg-white">
      <EmptyState icon="block" title="Access denied" text="You don't have permission to view this area. Ask a Super Admin to grant access." action={<LinkBtn href="/admin/" icon="home">Go to dashboard</LinkBtn>} />
    </div>
  );
}
