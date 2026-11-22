import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { SiteBlocksNav } from "@/components/admin/site-blocks-nav";
import { PageHeader } from "@/components/admin/ui";
import { SITE_BLOCK_SECTIONS } from "@/lib/admin/site-block-sections";
import { can, PERMISSIONS, requireAdmin } from "@/lib/admin/session";

/*
 * Site blocks: the parts of the website outside the pages (header, footer, intro screen, theme
 * colours). Each has its own page under /admin/site-blocks/<section>; this layout keeps the
 * section menu beside it, so moving between sections only swaps the editor.
 */
export default function SiteBlocksLayout({ children }: LayoutProps<"/admin/site-blocks">) {
  return (
    <>
      <PageHeader
        title="Site blocks"
        description="The parts shown on every page. Leave a text empty to use the original wording; use the switches to hide a part. Changes appear on the website as soon as you save."
      />
      <Suspense fallback={<SectionsSkeleton />}>
        <Sections>{children}</Sections>
      </Suspense>
    </>
  );
}

async function Sections({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.settingsManage)) return <Forbidden permission={PERMISSIONS.settingsManage} />;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8">
      <SiteBlocksNav sections={SITE_BLOCK_SECTIONS} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SectionsSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8" aria-hidden="true">
      <div className="flex gap-1.5 xl:flex-col">
        {SITE_BLOCK_SECTIONS.map((s) => (
          <div key={s.slug} className="h-12 w-32 animate-pulse rounded-xl bg-surface-muted xl:h-15 xl:w-full" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  );
}
