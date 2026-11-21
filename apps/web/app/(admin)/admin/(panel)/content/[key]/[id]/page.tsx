import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionForm } from "@/components/admin/collection-form";
import { Forbidden } from "@/components/admin/forbidden";
import { DeleteButton } from "@/components/admin/delete-button";
import { Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { deleteCollectionItem } from "@/lib/admin/content-actions";
import { collectionByKey } from "@/lib/admin/content-config";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { apiUntyped } from "@/lib/api/client";

export const metadata: Metadata = { title: "Edit item" };

export default function EditItemPage({ params, searchParams }: PageProps<"/admin/content/[key]/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <EditItem params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditItem({ params, searchParams }: PageProps<"/admin/content/[key]/[id]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { key, id } = await params;
  const def = collectionByKey(key);
  if (!def || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const created = (await searchParams).saved === "created";

  const token = await sessionToken();
  const needsMedia = def.fields.some((f) => f.kind === "image");
  const [result, media] = await Promise.all([
    apiUntyped("get", `/api/v1/admin/${def.key}/{id}`, { token, params: { id } }),
    needsMedia ? mediaOptions(token) : Promise.resolve([]),
  ]);
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    return <Notice tone="danger">This item could not be loaded ({result.error.code}).</Notice>;
  }
  const item = result.data as Record<string, unknown> & { id: string; status: string; updatedAt: string };
  const title = String(item[def.titleField] ?? def.singular);

  return (
    <>
      <PageHeader
        title={title}
        description={`Shown on: ${def.usedOn}.`}
        crumbs={[
          { href: "/admin/content", label: "Website content" },
          { href: `/admin/content/${def.key}`, label: def.title },
        ]}
      />
      {created && (
        <div className="mb-6">
          <Notice tone="success">Created.</Notice>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,18rem)]">
        <Card>
          <CollectionForm def={def} item={item} media={media} />
        </Card>
        <Card title="Item">
          <p className="text-sm text-muted">
            Last changed <DateTime value={item.updatedAt} />
          </p>
          <div className="mt-6">
            <DeleteButton action={deleteCollectionItem.bind(null, def.key, item.id)} confirm={`Delete "${title}"? This cannot be undone.`}>
              Delete {def.singular}
            </DeleteButton>
          </div>
        </Card>
      </div>
    </>
  );
}
