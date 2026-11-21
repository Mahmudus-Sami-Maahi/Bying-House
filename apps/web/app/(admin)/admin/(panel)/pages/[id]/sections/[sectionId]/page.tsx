import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { SectionForm } from "@/components/admin/section-form";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import type { SectionTypeDescriptor } from "@/lib/admin/section-types";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Edit section" };

const UUID = /^[0-9a-f-]{36}$/i;

export default function EditSectionPage({ params }: PageProps<"/admin/pages/[id]/sections/[sectionId]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <EditSection params={params} />
    </Suspense>
  );
}

async function EditSection({ params }: Pick<PageProps<"/admin/pages/[id]/sections/[sectionId]">, "params">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { id, sectionId } = await params;
  if (!UUID.test(id) || !UUID.test(sectionId)) notFound();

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
  const index = page.sections.findIndex((s) => s.id === sectionId);
  if (index < 0) notFound();
  const section = page.sections[index];
  const type = typesResult.ok ? (typesResult.data as SectionTypeDescriptor[]).find((t) => t.type === section.type) : undefined;

  return (
    <>
      <PageHeader
        title={type?.name ?? section.type}
        description={`Section ${index + 1} of ${page.sections.length} on ${page.title} · #${section.key}`}
        crumbs={[
          { href: "/admin/pages", label: "Pages" },
          { href: `/admin/pages/${page.id}`, label: page.title },
        ]}
      />
      {!type ? (
        <Notice tone="danger">
          The section type “{section.type}” is not supported any more. Delete this section on the{" "}
          <Link href={`/admin/pages/${page.id}`} className="underline">
            page
          </Link>{" "}
          or ask a developer to migrate it.
        </Notice>
      ) : (
        <Card description={type.description}>
          <SectionForm
            pageId={page.id}
            slug={page.slug}
            type={type}
            section={{ id: section.id, key: section.key, isVisible: section.isVisible, data: section.data, updatedAt: section.updatedAt }}
            media={media}
          />
        </Card>
      )}
    </>
  );
}
