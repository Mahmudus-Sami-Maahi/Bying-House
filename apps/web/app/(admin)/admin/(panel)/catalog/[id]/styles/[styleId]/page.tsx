import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { StyleForm } from "@/components/admin/site-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { deleteStyle } from "@/lib/admin/site-actions";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Edit style" };

export default function EditStylePage({ params }: PageProps<"/admin/catalog/[id]/styles/[styleId]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <EditStyle params={params} />
    </Suspense>
  );
}

async function EditStyle({ params }: Pick<PageProps<"/admin/catalog/[id]/styles/[styleId]">, "params">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.catalogWrite)) return <Forbidden permission={PERMISSIONS.catalogWrite} />;
  const { id, styleId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(styleId)) notFound();
  const token = await sessionToken();
  const [category, media] = await Promise.all([api("get", "/api/v1/admin/catalog/categories/{id}", { token, params: { id } }), mediaOptions(token)]);
  if (!category.ok) notFound();
  const style = category.data.styles.find((s) => s.id === styleId);
  if (!style) notFound();

  return (
    <>
      <PageHeader
        title={style.name}
        crumbs={[
          { href: "/admin/catalog", label: "Catalog" },
          { href: `/admin/catalog/${id}`, label: category.data.name },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,16rem)]">
        <Card>
          <StyleForm categoryId={id} categorySlug={category.data.slug} style={style} media={media} />
        </Card>
        <Card title="Style">
          <DeleteButton action={deleteStyle.bind(null, id, category.data.slug, style.id)} confirm={`Delete the style "${style.name}"?`}>
            Delete style
          </DeleteButton>
        </Card>
      </div>
    </>
  );
}
