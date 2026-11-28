import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockEditor, BlockEditorSkeleton } from "@/components/admin/block-editor";
import { siteBlockSection } from "@/lib/admin/site-block-sections";
import { can, PERMISSIONS, requireAdmin } from "@/lib/admin/session";

// A fixed title: reading the address in generateMetadata() blocks the page from being prefetched
// ("Blocking Route"). The section's name is in the page heading and the section menu.
export const metadata: Metadata = { title: "Site blocks" };

/** One site block's editor (header, footer, intro screen or theme colours); its fields come from the API (block-types.ts). */
export default function SiteBlockPage({ params }: PageProps<"/admin/site-blocks/[block]">) {
  return (
    <Suspense fallback={<BlockEditorSkeleton />}>
      <Editor params={params} />
    </Suspense>
  );
}

async function Editor({ params }: Pick<PageProps<"/admin/site-blocks/[block]">, "params">) {
  const section = siteBlockSection((await params).block);
  if (!section) notFound();
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.settingsManage)) return null; // the layout shows "No access"
  return <BlockEditor blockKey={section.key} icon={section.icon} related={section.related} />;
}
