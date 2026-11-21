import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { CategoryForm } from "@/components/admin/site-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Add category" };

export default function NewCategoryPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <NewCategory />
    </Suspense>
  );
}

async function NewCategory() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.catalogWrite)) return <Forbidden permission={PERMISSIONS.catalogWrite} />;
  const media = await mediaOptions(await sessionToken());
  return (
    <>
      <PageHeader
        title="Add category"
        description="Create it as a draft, add a gallery and styles, then publish it."
        crumbs={[{ href: "/admin/catalog", label: "Catalog" }]}
      />
      <Card className="max-w-3xl">
        <CategoryForm category={null} media={media} />
      </Card>
    </>
  );
}
