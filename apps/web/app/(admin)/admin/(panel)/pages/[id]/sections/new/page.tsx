import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { SectionForm } from "@/components/admin/section-form";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import type { SectionTypeDescriptor } from "@/lib/admin/section-types";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Add a section" };

export default function NewSectionPage({ params, searchParams }: PageProps<"/admin/pages/[id]/sections/new">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <NewSection params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewSection({ params, searchParams }: PageProps<"/admin/pages/[id]/sections/new">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const query = await searchParams;
  const typeKey = typeof query.type === "string" ? query.type : "";
  const after = typeof query.after === "string" && /^[0-9a-f-]{36}$/i.test(query.after) ? query.after : null;
  if (!typeKey) redirect(`/admin/pages/${id}`);

  const token = await sessionToken();
  const [pageResult, typesResult, media] = await Promise.all([
    api("get", "/api/v1/admin/pages/{id}", { token, params: { id } }),
    api("get", "/api/v1/admin/section-types", { token }),
    mediaOptions(token),
  ]);
  if (!pageResult.ok) {
    if (pageResult.error.status === 404) notFound();
    return <Notice tone="danger">This page could not be loaded ({pageResult.error.code}).</Notice>;
  }
  const page = pageResult.data;
  const type = typesResult.ok ? (typesResult.data as SectionTypeDescriptor[]).find((t) => t.type === typeKey) : undefined;
  if (!type) notFound();
  const afterIndex = after ? page.sections.findIndex((s) => s.id === after) : -1;

  return (
    <>
      <PageHeader
        title={`Add: ${type.name}`}
        description={afterIndex >= 0 ? `Inserted after section ${afterIndex + 1} of ${page.title}.` : `Added at the end of ${page.title}.`}
        crumbs={[
          { href: "/admin/pages", label: "Pages" },
          { href: `/admin/pages/${page.id}`, label: page.title },
        ]}
      />
      <Card description={type.description}>
        <SectionForm pageId={page.id} slug={page.slug} type={type} section={null} afterId={afterIndex >= 0 ? after : null} media={media} />
      </Card>
    </>
  );
}
