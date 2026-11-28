import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { MediaGrid } from "@/components/admin/media-grid";
import { MediaUploader } from "@/components/admin/media-uploader";
import { SubmitButton } from "@/components/admin/submit-button";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { copyExternalBatch } from "@/lib/admin/media-actions";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { isMediaFolder, MEDIA_FOLDER_LABELS, MEDIA_FOLDERS } from "@/lib/admin/media-folders";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Media library" };

const FILTERS = [
  { key: "all", label: "All images" },
  { key: "uploaded", label: "Uploaded" },
  { key: "external", label: "From Unsplash" },
  { key: "deleted", label: "Recently deleted" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];
const PAGE_SIZE = 48;
const BATCH = 10;
const deletedAt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

export default function MediaLibraryPage({ searchParams }: PageProps<"/admin/media">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <MediaLibrary searchParams={searchParams} />
    </Suspense>
  );
}

async function MediaLibrary({ searchParams }: Pick<PageProps<"/admin/media">, "searchParams">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const canWrite = can(admin, PERMISSIONS.mediaWrite);

  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const filter: Filter = FILTERS.some((f) => f.key === sp.filter) ? (sp.filter as Filter) : "all";
  const q = str(sp.q).slice(0, 100);
  // One admin section's images only (Team, Catalog…), or every section.
  const section = isMediaFolder(sp.section) ? sp.section : null;
  const page = Math.max(1, Number.parseInt(str(sp.page), 10) || 1);

  const token = await sessionToken();
  const [result, external] = await Promise.all([
    api("get", "/api/v1/admin/media", {
      token,
      query: {
        page,
        pageSize: PAGE_SIZE,
        ...(q ? { q } : {}),
        ...(section ? { folder: section } : {}),
        ...(filter === "uploaded" ? { source: "UPLOAD" as const } : filter === "external" ? { source: "EXTERNAL" as const } : {}),
        ...(filter === "deleted" ? { deleted: "true" as const } : {}),
      },
    }),
    api("get", "/api/v1/admin/media", { token, query: { source: "EXTERNAL", pageSize: 1 } }),
  ]);
  const externalCount = external.ok ? external.data.meta.total : 0;
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...(filter !== "all" ? { filter } : {}), ...(section ? { section } : {}), ...(q ? { q } : {}) });
    for (const [k, v] of Object.entries(patch)) {
      if (v === "" || v === "all" || v === 1) params.delete(k);
      else params.set(k, String(v));
    }
    const s = params.toString();
    return `/admin/media${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Media library"
        description="Every image the website can use. Upload new ones here; they are checked, cleaned of hidden data (such as GPS position) and saved as WebP."
      />
      <Notices sp={sp} token={token} />

      {canWrite && (
        <Card title="Upload images" className="mb-6">
          <MediaUploader key={section ?? "general"} />
        </Card>
      )}

      {canWrite && externalCount > 0 && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm text-ink-soft">
              <strong>{externalCount}</strong> {externalCount === 1 ? "image is" : "images are"} still loaded from Unsplash. Copying them onto
              our own server makes the website independent of Unsplash; every page using them switches automatically.
            </p>
            <form action={copyExternalBatch.bind(null, BATCH)}>
              <SubmitButton variant="outline" size="sm" pendingText="Copying… (about a minute)">
                Copy {Math.min(BATCH, externalCount)} to our server
              </SubmitButton>
            </form>
          </div>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter images" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={href({ filter: f.key, page: 1 })}
              aria-current={filter === f.key ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm ${filter === f.key ? "bg-ink text-white" : "text-ink-soft hover:bg-surface-muted"}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <form method="get" action="/admin/media" className="flex flex-wrap gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <label htmlFor="media-section" className="sr-only">
            Section
          </label>
          <select id="media-section" name="section" defaultValue={section ?? ""} className="field !h-10 w-auto">
            <option value="">All sections</option>
            {MEDIA_FOLDERS.map((f) => (
              <option key={f} value={f}>
                {MEDIA_FOLDER_LABELS[f]}
              </option>
            ))}
          </select>
          <label htmlFor="media-q" className="sr-only">
            Search images
          </label>
          <input id="media-q" name="q" defaultValue={q} placeholder="Search description or file name" className="field !h-10 w-64 max-w-full" />
          <button type="submit" className={button("outline", "sm")}>
            <Search className="size-4" aria-hidden="true" />
            <span className="sr-only">Search</span>
          </button>
        </form>
      </div>

      {!result.ok ? (
        <Notice tone="danger">The images could not be loaded ({result.error.code}).</Notice>
      ) : result.data.items.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted">
            {filter === "deleted" ? "Nothing was deleted recently." : q ? "No image matches this search." : "No images yet."}
          </p>
        </Card>
      ) : (
        <>
          <MediaGrid
            items={result.data.items.map((m) => ({
              id: m.id,
              url: m.url,
              alt: m.alt,
              width: m.width,
              height: m.height,
              source: m.source,
              deletedLabel: m.deletedAt ? deletedAt.format(new Date(m.deletedAt)) : null,
            }))}
            deletedView={filter === "deleted"}
            canWrite={canWrite}
            back={href({ page })}
          />
          {result.data.meta.totalPages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
              {page > 1 ? (
                <Link href={href({ page: page - 1 })} className={button("outline", "sm")}>
                  Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                Page {page} of {result.data.meta.totalPages} · {result.data.meta.total} images
              </span>
              {page < result.data.meta.totalPages ? (
                <Link href={href({ page: page + 1 })} className={button("outline", "sm")}>
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}

async function Notices({ sp, token }: { sp: Record<string, string | string[] | undefined>; token: string | undefined }) {
  const n = (key: string) => Number(sp[key]) || 0;
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  if (sp.notice === "bulk-deleted") {
    const deleted = n("deleted");
    const kept = n("kept");
    const failed = n("failed");
    return (
      <div className="mb-6">
        <Notice tone={kept > 0 || failed > 0 ? "danger" : "success"}>
          {deleted > 0 ? `${plural(deleted, "image was", "images were")} deleted (restorable from “Recently deleted” for 7 days).` : "Nothing was deleted."}
          {kept > 0 ? ` ${plural(kept, "image is", "images are")} still used on the website and ${kept === 1 ? "was" : "were"} kept. Open ${kept === 1 ? "it" : "each one"} to see where it is used, then replace it there or choose “Delete anyway”.` : ""}
          {failed > 0 ? ` ${plural(failed, "image", "images")} could not be deleted; try again.` : ""}
        </Notice>
        <KeptImages ids={typeof sp.keptIds === "string" ? sp.keptIds : ""} more={kept} token={token} />
      </div>
    );
  }
  if (sp.notice === "bulk-restored") {
    const restored = n("restored");
    const failed = n("failed");
    return (
      <div className="mb-6">
        <Notice tone={failed > 0 ? "danger" : "success"}>
          {plural(restored, "image was", "images were")} restored.
          {failed > 0 ? ` ${plural(failed, "image", "images")} could not be restored.` : ""}
        </Notice>
      </div>
    );
  }
  if (sp.notice === "deleted-everywhere") {
    const removed = n("removed");
    const hidden = n("hidden");
    return (
      <div className="mb-6">
        <Notice tone="success">
          The image was deleted and removed from {plural(removed, "place", "places")} on the website. It can be restored from “Recently deleted” for 7
          days, but it will not be put back in those places.
          {hidden > 0 ? ` ${plural(hidden, "page section was", "page sections were")} hidden because ${hidden === 1 ? "it needs" : "they need"} an image: open the page, add an image and show ${hidden === 1 ? "it" : "them"} again.` : ""}
        </Notice>
      </div>
    );
  }
  if (sp.notice === "deleted") {
    return (
      <div className="mb-6">
        <Notice tone="success">The image was deleted. It can be restored from “Recently deleted” for 7 days.</Notice>
      </div>
    );
  }
  if (sp.notice === "batch") {
    const copied = Number(sp.copied) || 0;
    const failed = Number(sp.failed) || 0;
    return (
      <div className="mb-6">
        <Notice tone={failed > 0 ? "danger" : "success"}>
          {copied} {copied === 1 ? "image was" : "images were"} copied to our server.
          {failed > 0 ? ` ${failed} could not be copied; try again later.` : ""}
        </Notice>
      </div>
    );
  }
  return null;
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Links to the images a delete kept because they are in use; each image's page lists where. */
async function KeptImages({ ids, more, token }: { ids: string; more: number; token: string | undefined }) {
  const list = ids.split(",").filter((id) => UUID.test(id)).slice(0, 12);
  if (list.length === 0) return null;
  const images = await Promise.all(list.map((id) => api("get", "/api/v1/admin/media/{id}", { token, params: { id } })));
  return (
    <ul className="mt-3 flex flex-wrap gap-2 text-sm">
      {images.map((r, i) => (
        <li key={list[i]}>
          <Link href={`/admin/media/${list[i]}`} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 text-ink hover:border-gold">
            {r.ok ? r.data.alt || "Image without description" : "Open image"}
            <span className="text-muted">· where it is used</span>
          </Link>
        </li>
      ))}
      {more > list.length && <li className="self-center text-muted">and {more - list.length} more</li>}
    </ul>
  );
}
