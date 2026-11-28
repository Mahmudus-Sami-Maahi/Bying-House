import { Suspense } from "react";
import { AreaNav } from "@/components/admin/area-nav";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/ui";
import { SEO_SECTIONS } from "@/lib/admin/seo-sections";
import { can, PERMISSIONS, requireAdmin } from "@/lib/admin/session";

/*
 * SEO: how the website appears in search engines and when it is shared. One page per section
 * under /admin/seo/<section>; this layout keeps the section menu beside it.
 */
export default function SeoLayout({ children }: LayoutProps<"/admin/seo">) {
  return (
    <>
      <PageHeader
        title="SEO"
        description="How the website appears in Google and other search engines, and when a link to it is shared. Page titles and descriptions are edited on each page and category."
      />
      <Suspense fallback={<SectionsSkeleton />}>
        <Sections>{children}</Sections>
      </Suspense>
    </>
  );
}

async function Sections({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const sections = SEO_SECTIONS.filter((s) => can(admin, s.permission));
  if (sections.length === 0) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8">
      <AreaNav label="SEO" items={sections.map((s) => ({ href: `/admin/seo/${s.slug}`, label: s.label, summary: s.summary, icon: s.icon }))} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SectionsSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8" aria-hidden="true">
      <div className="flex gap-1.5 xl:flex-col">
        {SEO_SECTIONS.map((s) => (
          <div key={s.slug} className="h-12 w-32 animate-pulse rounded-xl bg-surface-muted xl:h-15 xl:w-full" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  );
}
