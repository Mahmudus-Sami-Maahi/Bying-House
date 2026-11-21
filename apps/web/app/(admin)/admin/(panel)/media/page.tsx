import { Search } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { MediaUploader } from "@/components/admin/media-uploader";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { copyExternalBatch } from "@/lib/admin/media-actions";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";
import { photo } from "@/lib/site";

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
  const page = Math.max(1, Number.parseInt(str(sp.page), 10) || 1);

  const token = await sessionToken();
  const [result, external] = await Promise.all([
    api("get", "/api/v1/admin/media", {
      token,
      query: {
        page,
        pageSize: PAGE_SIZE,
        ...(q ? { q } : {}),
        ...(filter === "uploaded" ? { source: "UPLOAD" as const } : filter === "external" ? { source: "EXTERNAL" as const } : {}),
        ...(filter === "deleted" ? { deleted: "true" as const } : {}),
      },
    }),
    api("get", "/api/v1/admin/media", { token, query: { source: "EXTERNAL", pageSize: 1 } }),
  ]);
  const externalCount = external.ok ? external.data.meta.total : 0;
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...(filter !== "all" ? { filter } : {}), ...(q ? { q } : {}) });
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
      <Notices sp={sp} />

      {canWrite && (
        <Card title="Upload images" className="mb-6">
          <MediaUploader />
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
        <form method="get" action="/admin/media" className="flex gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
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
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {result.data.items.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/media/${m.id}`} className="group block overflow-hidden rounded-2xl border border-line bg-surface hover:border-gold">
                  <span className="relative block aspect-[4/3] bg-surface-muted">
                    <Image src={photo(m.url, 400)} alt="" fill sizes="(min-width: 1024px) 220px, 45vw" className="object-cover" />
                    {m.source === "EXTERNAL" && (
                      <span className="absolute top-2 left-2">
                        <Badge>Unsplash</Badge>
                      </span>
                    )}
                  </span>
                  <span className="block p-3">
                    <span className="line-clamp-2 text-sm text-ink">{m.alt || <em className="text-danger">No description</em>}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {m.width && m.height ? `${m.width} × ${m.height}` : "Size unknown"}
                      {m.deletedAt ? (
                        <>
                          {" "}
                          · deleted <DateTime value={m.deletedAt} />
                        </>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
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

function Notices({ sp }: { sp: Record<string, string | string[] | undefined> }) {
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
