import type { Metadata } from "next";
import Link from "next/link";
import type { ListProps } from "@/components/admin/cms/types";
import { can, requireUser } from "@/lib/auth";
import { DEFAULTS, readSettingFresh } from "@/lib/settings";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, SearchInput, Select, StatCard, Table, Td, sp1 } from "@/components/admin/ui";
import { ActionForm, SubmitButton, Tabs } from "@/components/admin/client";
import { SettingsFields } from "@/components/admin/cms/SettingsFields";
import { buildSeoIndex } from "@/components/admin/cms/seo-index";
import { scoreTone } from "@/components/admin/cms/seo-score";
import { Icon } from "@/components/ui/Icon";
import { saveSetting } from "../settings/actions";

export const metadata: Metadata = { title: "SEO" };

const FILTERS: Record<string, string> = { "": "All URLs", low: "Score below 90", "no-title": "Missing title", "no-desc": "Missing description", noindex: "Noindex", "no-og": "Missing OG image", "no-row": "No SEO entry yet" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("seo.view");
  const sp = await searchParams;
  const q = sp1(sp, "q").toLowerCase();
  const filter = sp1(sp, "filter");
  const [all, global] = await Promise.all([buildSeoIndex(), readSettingFresh("seo.global")]);
  const entries = all.filter((e) => {
    if (q && !(e.path.toLowerCase().includes(q) || e.label.toLowerCase().includes(q))) return false;
    switch (filter) {
      case "low": return e.score < 90;
      case "no-title": return !e.row?.title;
      case "no-desc": return !e.row?.description;
      case "noindex": return e.row?.robotsIndex === false;
      case "no-og": return !e.row?.ogImage;
      case "no-row": return !e.row;
      default: return true;
    }
  });
  const avg = all.length ? Math.round(all.reduce((a, e) => a + e.score, 0) / all.length) : 0;
  const perfect = all.filter((e) => e.score === 100).length;
  const edit = can(user, "seo.edit");

  const list = (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Average score" value={`${avg}/100`} icon="speed" tone={scoreTone(avg)} />
        <StatCard label="URLs tracked" value={all.length} icon="link" tone="blue" />
        <StatCard label="Perfect (100)" value={perfect} icon="verified" tone="green" />
        <StatCard label="Need attention" value={all.filter((e) => e.score < 90).length} icon="warning" tone="amber" href="/admin/seo/?filter=low" />
      </div>
      <FilterBar action="/admin/seo/">
        <SearchInput defaultValue={sp1(sp, "q")} placeholder="Search path or title…" />
        <Select name="filter" defaultValue={filter} aria-label="Filter" className="sm:w-56">
          {Object.entries(FILTERS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
      </FilterBar>
      <Card padded={false}>
        {entries.length === 0 ? (
          <EmptyState icon="travel_explore" title="No URLs match" />
        ) : (
          <Table head={["Score", "URL", "Meta title", "Robots", ""]}>
            {entries.map((e) => (
              <tr key={e.path} className="hover:bg-gray-50/60">
                <Td className="w-20">
                  <Badge tone={scoreTone(e.score)} className="min-w-12 justify-center">{e.score}</Badge>
                </Td>
                <Td>
                  <Link href={e.editHref} className="font-semibold hover:text-brand-700">{e.label}</Link>
                  <p className="font-mono text-xs text-muted">{e.path}</p>
                </Td>
                <Td className="max-w-xs">
                  <p className={e.row?.title ? "truncate text-sm" : "text-xs text-amber-700"}>{e.row?.title || "Using page title (not set)"}</p>
                  <p className={e.row?.description ? "truncate text-xs text-muted" : "text-xs text-amber-700"}>{e.row?.description || "No meta description"}</p>
                </Td>
                <Td>{e.row?.robotsIndex === false ? <Badge tone="red">noindex</Badge> : <Badge tone="green">index</Badge>}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <a href={e.path} target="_blank" rel="noreferrer" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" title="View" aria-label="View page"><Icon name="open_in_new" /></a>
                    {e.contentHref && <Link href={e.contentHref} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" title="Edit content" aria-label="Edit content"><Icon name="description" /></Link>}
                    {edit && <Link href={e.editHref} className="grid size-9 place-items-center rounded-lg text-brand-700 hover:bg-brand-50" title="Edit SEO" aria-label="Edit SEO"><Icon name="tune" /></Link>}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );

  const globalForm = (
    <ActionForm action={saveSetting} className="rounded-2xl border border-line bg-white p-5">
      <input type="hidden" name="__key" value="seo.global" />
      <p className="mb-5 text-sm text-muted">Site-wide defaults, verification codes, analytics, organisation schema and robots.txt. Per-URL settings override these.</p>
      <fieldset disabled={!edit}>
        <SettingsFields settingKey="seo.global" value={global as unknown as Record<string, unknown>} defaults={DEFAULTS["seo.global"] as unknown as Record<string, unknown>} />
      </fieldset>
      <div className="mt-6 flex justify-end border-t border-line pt-4">{edit && <SubmitButton>Save global SEO</SubmitButton>}</div>
    </ActionForm>
  );

  return (
    <>
      <PageHeader title="SEO" icon="travel_explore" description="Every SEO data point for every URL is editable here." actions={edit && <LinkBtn href="/admin/seo/new/" icon="add">Add URL</LinkBtn>} />
      <Tabs
        tabs={[
          { key: "urls", label: "URLs & scores", icon: "list", content: list },
          { key: "global", label: "Global SEO", icon: "public", content: globalForm },
          {
            key: "tools",
            label: "Tools",
            icon: "build",
            content: (
              <Card>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["/sitemap.xml", "XML sitemap", "map"],
                    ["/robots.txt", "robots.txt", "smart_toy"],
                    ["/manifest.webmanifest", "Web app manifest", "install_mobile"],
                    ["/admin/redirects/", "Redirect manager", "alt_route"],
                  ].map(([href, label, icon]) => (
                    <li key={href}>
                      <a href={href} target={href.startsWith("/admin") ? undefined : "_blank"} rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-line p-4 hover:bg-gray-50">
                        <Icon name={icon} className="text-2xl text-brand-600" />
                        <span>
                          <span className="block font-semibold">{label}</span>
                          <span className="font-mono text-xs text-muted">{href}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}
