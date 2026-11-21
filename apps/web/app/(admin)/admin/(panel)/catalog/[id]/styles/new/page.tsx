import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { StyleForm } from "@/components/admin/site-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Add style" };

export default function NewStylePage({ params }: PageProps<"/admin/catalog/[id]/styles/new">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <NewStyle params={params} />
    </Suspense>
  );
}

async function NewStyle({ params }: Pick<PageProps<"/admin/catalog/[id]/styles/new">, "params">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.catalogWrite)) return <Forbidden permission={PERMISSIONS.catalogWrite} />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const token = await sessionToken();
  const [category, media] = await Promise.all([api("get", "/api/v1/admin/catalog/categories/{id}", { token, params: { id } }), mediaOptions(token)]);
  if (!category.ok) notFound();

  return (
    <>
      <PageHeader
        title="Add a style"
        description={`To ${category.data.name}. New styles go to the end of the list.`}
        crumbs={[
          { href: "/admin/catalog", label: "Catalog" },
          { href: `/admin/catalog/${id}`, label: category.data.name },
        ]}
      />
      <Card className="max-w-2xl">
        <StyleForm categoryId={id} categorySlug={category.data.slug} style={null} media={media} />
      </Card>
    </>
  );
}
