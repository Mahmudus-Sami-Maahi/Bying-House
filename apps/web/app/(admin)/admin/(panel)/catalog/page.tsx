import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { MoveButtons, StatusToggle } from "@/components/admin/row-actions";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { STATUS_LABELS } from "@/lib/admin/content-config";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { deleteCategory, moveCategory, setCategoryStatus } from "@/lib/admin/site-actions";
import { api } from "@/lib/api/client";
import { photo } from "@/lib/site";

export const metadata: Metadata = { title: "Catalog" };

export default function CatalogPage({ searchParams }: PageProps<"/admin/catalog">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading the catalog…</p>}>
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}

async function Catalog({ searchParams }: Pick<PageProps<"/admin/catalog">, "searchParams">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.catalogWrite)) return <Forbidden permission={PERMISSIONS.catalogWrite} />;
  const deleted = (await searchParams).deleted === "1";

  const result = await api("get", "/api/v1/admin/catalog/categories", { token: await sessionToken() });
  const categories = result.ok ? result.data : [];
  const ids = categories.map((c) => c.id);

  return (
    <>
      <PageHeader
        title="Catalog"
        description="Product categories (each has its own page at /products/…) and the styles shown in them."
        action={
          <Link href="/admin/catalog/new" className={button("primary", "md")}>
            Add category
          </Link>
        }
      />
      {deleted && (
        <div className="mb-6">
          <Notice tone="success">The category has been deleted.</Notice>
        </div>
      )}
      {!result.ok ? (
        <Notice tone="danger">The catalog is not available right now ({result.error.code}).</Notice>
      ) : categories.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            No categories yet.{" "}
            <Link href="/admin/catalog/new" className="font-medium text-ink underline">
              Add the first category
            </Link>
            .
          </p>
        </Card>
      ) : (
        <Card>
          <ol className="divide-y divide-line">
            {categories.map((c, i) => {
              const published = c.status === "PUBLISHED";
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                  <MoveButtons
                    label={c.name}
                    up={i > 0 ? moveCategory.bind(null, ids, c.id, "up") : null}
                    down={i < ids.length - 1 ? moveCategory.bind(null, ids, c.id, "down") : null}
                  />
                  <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                    {c.cover && <Image src={photo(c.cover.url, 200)} alt="" fill sizes="48px" className="object-cover" />}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <Link href={`/admin/catalog/${c.id}`} className="block truncate font-medium hover:underline">
                      {c.name}
                    </Link>
                    <span className="block truncate text-xs text-muted">
                      /products/{c.slug} · {c.styleCount} {c.styleCount === 1 ? "style" : "styles"}
                    </span>
                  </div>
                  <Badge tone={published ? "success" : "neutral"}>{STATUS_LABELS[c.status]}</Badge>
                  <StatusToggle
                    label={c.name}
                    published={published}
                    action={setCategoryStatus.bind(null, c.id, c.slug, published ? "DRAFT" : "PUBLISHED")}
                  />
                  <Link href={`/admin/catalog/${c.id}`} className={button("outline", "sm", "!h-8 !px-3")}>
                    Edit<span className="sr-only"> {c.name}</span>
                  </Link>
                  <DeleteButton
                    action={deleteCategory.bind(null, c.id, c.slug)}
                    confirm={`Delete the category "${c.name}" and its ${c.styleCount} ${c.styleCount === 1 ? "style" : "styles"}? Its images stay in the media library.`}
                  >
                    Delete<span className="sr-only"> {c.name}</span>
                  </DeleteButton>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </>
  );
}
