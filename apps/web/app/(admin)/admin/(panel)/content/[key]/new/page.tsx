import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionForm } from "@/components/admin/collection-form";
import { Forbidden } from "@/components/admin/forbidden";
import { Card, PageHeader } from "@/components/admin/ui";
import { collectionByKey } from "@/lib/admin/content-config";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Add item" };

export default function NewItemPage({ params }: PageProps<"/admin/content/[key]/new">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <NewItem params={params} />
    </Suspense>
  );
}

async function NewItem({ params }: Pick<PageProps<"/admin/content/[key]/new">, "params">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { key } = await params;
  const def = collectionByKey(key);
  if (!def) notFound();
  const needsMedia = def.fields.some((f) => f.kind === "image");
  const media = needsMedia ? await mediaOptions(await sessionToken()) : [];

  return (
    <>
      <PageHeader
        title={`Add ${def.singular}`}
        description={`Shown on: ${def.usedOn}. New items go to the end of the list.`}
        crumbs={[
          { href: "/admin/content", label: "Website content" },
          { href: `/admin/content/${def.key}`, label: def.title },
        ]}
      />
      <Card className="max-w-2xl">
        <CollectionForm def={def} item={null} media={media} />
      </Card>
    </>
  );
}
