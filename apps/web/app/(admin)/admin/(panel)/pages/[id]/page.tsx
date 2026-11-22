import { Eye, EyeOff, ExternalLink, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { PageSeoForm } from "@/components/admin/page-forms";
import { MoveButtons } from "@/components/admin/row-actions";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { STATUS_LABELS } from "@/lib/admin/content-config";
import { mediaOptions } from "@/lib/admin/media";
import { deleteSection, moveSection, setPagePublished, setSectionVisible } from "@/lib/admin/page-actions";
import { sectionSummary, type SectionTypeDescriptor } from "@/lib/admin/section-types";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Edit page" };

const SAVED: Record<string, string> = {
  "section-created": "The section has been added.",
  "section-deleted": "The section has been deleted.",
};

export default function PageEditorPage({ params, searchParams }: PageProps<"/admin/pages/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <PageEditor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PageEditor({ params, searchParams }: PageProps<"/admin/pages/[id]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const savedParam = (await searchParams).saved;
  const saved = typeof savedParam === "string" ? SAVED[savedParam] : undefined;

  const token = await sessionToken();
  const [result, typesResult, media] = await Promise.all([
    api("get", "/api/v1/admin/pages/{id}", { token, params: { id } }),
    api("get", "/api/v1/admin/section-types", { token }),
    mediaOptions(token),
  ]);
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    return <Notice tone="danger">This page could not be loaded ({result.error.code}).</Notice>;
  }
  const page = result.data;
  const types = typesResult.ok ? (typesResult.data as SectionTypeDescriptor[]) : [];
  const typeName = (type: string) => types.find((t) => t.type === type)?.name ?? `Unknown type "${type}"`;
  const ids = page.sections.map((s) => s.id);
  const published = page.status === "PUBLISHED";
  const canPublish = can(admin, PERMISSIONS.contentPublish);

  return (
    <>
      <PageHeader
        title={page.title}
        description={page.path}
        crumbs={[{ href: "/admin/pages", label: "Pages" }]}
        action={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={published ? "success" : "neutral"}>{STATUS_LABELS[page.status]}</Badge>
            {published && (
              <Link href={page.path} target="_blank" rel="noopener" className={button("outline", "sm")}>
                View on website <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            )}
            {canPublish && (
              <form action={setPagePublished.bind(null, page.id, page.slug, !published)}>
                <SubmitButton variant={published ? "outline" : "primary"} size="sm" pendingText="…">
                  {published ? "Unpublish page" : "Publish page"}
                </SubmitButton>
              </form>
            )}
          </span>
        }
      />
      {saved && (
        <div className="mb-6">
          <Notice tone="success">{saved}</Notice>
        </div>
      )}
      {!published && (
        <div className="mb-6">
          <Notice>This page is a draft: visitors get “page not found” until it is published.</Notice>
        </div>
      )}

      <div className="space-y-6">
        <Card title="Sections" description="Shown on the page from top to bottom. Hidden sections stay here but are not shown on the website.">
          {page.sections.length === 0 ? (
            <p className="py-4 text-sm text-muted">This page has no sections yet.</p>
          ) : (
            <ol className="divide-y divide-line">
              {page.sections.map((s, i) => {
                const summary = sectionSummary(s.data);
                const name = typeName(s.type);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                    <MoveButtons
                      label={`${name} #${s.key}`}
                      up={i > 0 ? moveSection.bind(null, page.id, page.slug, ids, s.id, "up") : null}
                      down={i < ids.length - 1 ? moveSection.bind(null, page.id, page.slug, ids, s.id, "down") : null}
                    />
                    <div className={`min-w-0 flex-1 ${s.isVisible ? "" : "opacity-60"}`}>
                      <Link href={`/admin/pages/${page.id}/sections/${s.id}`} className="block truncate font-medium hover:underline">
                        {name}
                        <span className="font-normal text-muted"> · #{s.key}</span>
                      </Link>
                      {summary && <span className="block truncate text-xs text-muted">{summary}</span>}
                    </div>
                    {!s.isVisible && <Badge>Hidden</Badge>}
                    <form action={setSectionVisible.bind(null, page.slug, s.id, !s.isVisible)}>
                      <SubmitButton variant="outline" size="sm" pendingText="…" className="!h-8 !px-3">
                        {s.isVisible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                        {s.isVisible ? "Hide" : "Show"}
                        <span className="sr-only">
                          {" "}
                          section {name} #{s.key}
                        </span>
                      </SubmitButton>
                    </form>
                    <Link href={`/admin/pages/${page.id}/sections/${s.id}`} className={button("outline", "sm", "!h-8 !px-3")}>
                      <Pencil className="size-4" aria-hidden="true" /> Edit
                      <span className="sr-only">
                        {" "}
                        section {name} #{s.key}
                      </span>
                    </Link>
                    <DeleteButton
                      action={deleteSection.bind(null, page.id, page.slug, s.id)}
                      confirm={`Delete the section "${name}" (#${s.key})? Its text cannot be recovered.`}
                    >
                      Delete
                      <span className="sr-only">
                        {" "}
                        section {name} #{s.key}
                      </span>
                    </DeleteButton>
                  </li>
                );
              })}
            </ol>
          )}

          <form
            action={`/admin/pages/${page.id}/sections/new`}
            method="get"
            className="mt-6 grid gap-3 rounded-xl border border-dashed border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <div>
              <label htmlFor="new-type" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
                Add a section
              </label>
              <select id="new-type" name="type" className="field" required defaultValue="">
                <option value="" disabled>
                  Choose a type…
                </option>
                {types.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-after" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
                Position
              </label>
              <select id="new-after" name="after" className="field" defaultValue={ids.at(-1) ?? ""}>
                {page.sections.map((s, i) => (
                  <option key={s.id} value={s.id}>
                    After {i + 1}. {typeName(s.type)} (#{s.key})
                  </option>
                ))}
                {page.sections.length === 0 && <option value="">At the top</option>}
              </select>
            </div>
            <button type="submit" className={button("primary", "md")}>
              Continue
            </button>
          </form>
        </Card>

        <Card title="Search engines & sharing" description="How the page appears in Google and when a link is shared.">
          <PageSeoForm page={page} media={media} />
        </Card>
      </div>
    </>
  );
}
