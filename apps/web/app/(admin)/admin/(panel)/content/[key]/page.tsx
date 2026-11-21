import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { MoveButtons, StatusToggle } from "@/components/admin/row-actions";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { moveCollectionItem, setCollectionStatus } from "@/lib/admin/content-actions";
import { type CollectionAdmin, collectionByKey, STATUS_LABELS } from "@/lib/admin/content-config";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { apiUntyped } from "@/lib/api/client";

export const metadata: Metadata = { title: "Website content" };

type Row = { id: string; status: string; [field: string]: unknown };

export default function CollectionListPage({ params, searchParams }: PageProps<"/admin/content/[key]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <CollectionList params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CollectionList({ params, searchParams }: PageProps<"/admin/content/[key]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { key } = await params;
  const def = collectionByKey(key);
  if (!def) notFound();
  const deleted = (await searchParams).deleted === "1";

  const result = await apiUntyped("get", `/api/v1/admin/${def.key}`, { token: await sessionToken() });
  const rows = result.ok ? (result.data as Row[]) : [];
  const groups = def.scope
    ? def.scope.options.map((o) => ({ label: o.label, rows: rows.filter((r) => r[def.scope!.field] === o.value) }))
    : [{ label: null, rows }];

  return (
    <>
      <PageHeader
        title={def.title}
        description={`${def.description} Shown on: ${def.usedOn}.`}
        crumbs={[{ href: "/admin/content", label: "Website content" }]}
        action={
          <Link href={`/admin/content/${def.key}/new`} className={button("primary", "md")}>
            Add {def.singular}
          </Link>
        }
      />
      {deleted && (
        <div className="mb-6">
          <Notice tone="success">Deleted.</Notice>
        </div>
      )}
      {!result.ok ? (
        <Notice tone="danger">This list is not available right now ({result.error.code}).</Notice>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <Card key={group.label ?? "all"} title={group.label ?? undefined}>
              {group.rows.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">Nothing here yet.</p>
              ) : (
                <ol className="divide-y divide-line">
                  {group.rows.map((row, i) => (
                    <ItemRow key={row.id} def={def} row={row} first={i === 0} last={i === group.rows.length - 1} />
                  ))}
                </ol>
              )}
            </Card>
          ))}
          <p className="text-xs text-muted">Use the arrows to change the order on the website. Only published items are shown there.</p>
        </div>
      )}
    </>
  );
}

function ItemRow({ def, row, first, last }: { def: CollectionAdmin; row: Row; first: boolean; last: boolean }) {
  const title = String(row[def.titleField] ?? "Untitled");
  const subtitle = def.subtitleField ? String(row[def.subtitleField] ?? "") : "";
  const published = row.status === "PUBLISHED";
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <MoveButtons
        label={title}
        up={first ? null : moveCollectionItem.bind(null, def.key, row.id, "up")}
        down={last ? null : moveCollectionItem.bind(null, def.key, row.id, "down")}
      />
      <div className="min-w-0 flex-1">
        <Link href={`/admin/content/${def.key}/${row.id}`} className="block truncate font-medium hover:underline">
          {title}
        </Link>
        {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
      </div>
      <Badge tone={published ? "success" : row.status === "DRAFT" ? "neutral" : "danger"}>{STATUS_LABELS[row.status] ?? row.status}</Badge>
      <StatusToggle
        label={title}
        published={published}
        action={setCollectionStatus.bind(null, def.key, row.id, published ? "DRAFT" : "PUBLISHED")}
      />
      <Link href={`/admin/content/${def.key}/${row.id}`} className={button("outline", "sm", "!h-8 !px-3")}>
        Edit<span className="sr-only"> {title}</span>
      </Link>
    </li>
  );
}
