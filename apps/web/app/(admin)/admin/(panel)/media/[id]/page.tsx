import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { MediaAltForm, MediaFolderForm } from "@/components/admin/media-forms";
import { MEDIA_FOLDER_LABELS } from "@/lib/admin/media-folders";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { copyMediaToServer, deleteMedia, deleteMediaEverywhere, restoreMedia } from "@/lib/admin/media-actions";
import { siteBlockHref } from "@/lib/admin/site-block-sections";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";
import { photo } from "@/lib/site";

export const metadata: Metadata = { title: "Image" };

type Usage = { kind: string; id: string; parentId: string | null; label: string };

/** Where to edit each kind of use (the API names the use; the admin knows its screens). */
function usageHref(u: Usage): string | null {
  switch (u.kind) {
    case "settings_logo":
    case "settings_og_image":
      return "/admin/settings";
    case "page_og_image":
      return `/admin/pages/${u.parentId}`;
    case "page_section":
      return `/admin/pages/${u.parentId}/sections/${u.id}`;
    case "category_cover":
    case "category_gallery":
      return `/admin/catalog/${u.parentId}`;
    case "style":
      return `/admin/catalog/${u.parentId}/styles/${u.id}`;
    case "certification":
      return `/admin/content/certifications/${u.id}`;
    case "sustainability_pillar":
      return `/admin/content/sustainability-pillars/${u.id}`;
    case "site_block":
      return siteBlockHref(u.id);
    case "team_member":
      return `/admin/content/team/${u.id}`;
    default:
      return null;
  }
}

const NOTICES: Record<string, { tone: "success" | "danger"; text: string }> = {
  restored: { tone: "success", text: "The image was restored." },
  copied: { tone: "success", text: "The image is now stored on our server. Every page using it switched to the copy." },
  "copy-failed": { tone: "danger", text: "The image could not be copied. Try again later." },
  "style-photo": { tone: "danger", text: "The image could not be deleted: it is the photo of a style, and a style needs a photo. Choose another photo for that style, or delete the style, first." },
  "places-forbidden": { tone: "danger", text: "The image could not be deleted: some of the places below need a permission your role does not have (site settings or catalog)." },
  "delete-failed": { tone: "danger", text: "The image could not be deleted. Try again." },
};

const bytes = (n: number | null) => (n === null ? "—" : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export default function MediaItemPage({ params, searchParams }: PageProps<"/admin/media/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <MediaItem params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MediaItem({ params, searchParams }: PageProps<"/admin/media/[id]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const canWrite = can(admin, PERMISSIONS.mediaWrite);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const noticeKey = (await searchParams).notice;
  const notice = typeof noticeKey === "string" ? NOTICES[noticeKey] : undefined;

  const token = await sessionToken();
  const [result, usageResult] = await Promise.all([
    api("get", "/api/v1/admin/media/{id}", { token, params: { id } }),
    api("get", "/api/v1/admin/media/{id}/usage", { token, params: { id } }),
  ]);
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    return <Notice tone="danger">This image could not be loaded ({result.error.code}).</Notice>;
  }
  const m = result.data;
  const usage = (usageResult.ok ? usageResult.data : []) as Usage[];
  const deleted = Boolean(m.deletedAt);
  const isStylePhoto = usage.some((u) => u.kind === "style");
  const places = usage.length === 1 ? "1 place" : `${usage.length} places`;
  // After a refused delete, the way forward is offered right at the top (not only in Actions further down).
  const inUseBanner = noticeKey === "in-use" && !deleted && usage.length > 0;
  const deleteAnyway = (
    <DeleteButton
      action={deleteMediaEverywhere.bind(null, m.id)}
      confirm={`Delete this image anyway? It is removed from the ${usage.length === 1 ? "place" : places} listed under “Where it is used”, which are left without an image; page sections that need an image are hidden until you add one. You can restore the image from “Recently deleted” for 7 days, but it will not be put back in those places.`}
    >
      Delete anyway
    </DeleteButton>
  );

  return (
    <>
      <PageHeader
        title={m.originalFilename ?? (m.source === "EXTERNAL" ? "Unsplash image" : "Image")}
        description={m.alt || "No description yet"}
        crumbs={[{ href: "/admin/media", label: "Media library" }]}
        action={
          <span className="flex flex-wrap gap-2">
            <Badge tone="gold">{MEDIA_FOLDER_LABELS[m.folder]}</Badge>
            {m.source === "EXTERNAL" ? <Badge>From Unsplash</Badge> : <Badge tone="success">On our server</Badge>}
            {deleted && <Badge tone="danger">Deleted</Badge>}
          </span>
        }
      />
      {notice && (
        <div className="mb-6">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}
      {inUseBanner && (
        <div role="status" className="mb-6 rounded-xl border border-danger/30 bg-danger/5 px-4 py-4 text-sm sm:px-5">
          <p className="font-medium text-danger">Not deleted yet: this image is still used in {places} on the website.</p>
          {isStylePhoto ? (
            <p className="mt-1.5 text-ink-soft">
              It is the photo of a style, and a style always needs a photo. Choose another photo for that style (or delete the style) first,
              then delete the image.
            </p>
          ) : (
            <>
              <p className="mt-1.5 text-ink-soft">
                Replace it in those places first (see{" "}
                <a href="#where-used" className="text-gold hover:underline">
                  where it is used
                </a>
                ), or delete it anyway: it is then removed from {usage.length === 1 ? "that place" : "all of them"}, which are left without an image.
              </p>
              {canWrite && <div className="mt-3">{deleteAnyway}</div>}
            </>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-surface-muted">
            <Image src={photo(m.url, 1200)} alt={m.alt} fill sizes="(min-width: 1024px) 560px, 100vw" className="object-contain" />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <dt className="text-muted">Size</dt>
            <dd>{m.width && m.height ? `${m.width} × ${m.height} px` : "—"}</dd>
            <dt className="text-muted">File</dt>
            <dd>
              {m.mimeType ?? "—"} · {bytes(m.sizeBytes)}
            </dd>
            <dt className="text-muted">Added</dt>
            <dd>
              <DateTime value={m.createdAt} />
              {m.uploadedBy ? ` by ${m.uploadedBy.name}` : ""}
            </dd>
            <dt className="text-muted">Address</dt>
            <dd className="truncate">
              <a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold hover:underline">
                Open the image <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </dd>
          </dl>
        </Card>

        <div className="space-y-6">
          <Card title="Description">
            <MediaAltForm id={m.id} alt={m.alt} readOnly={!canWrite || deleted} />
          </Card>

          <Card title="Section">
            <MediaFolderForm id={m.id} folder={m.folder} readOnly={!canWrite || deleted} />
          </Card>

          <div id="where-used" className="scroll-mt-6">
            <Card title="Where it is used" description={usage.length === 0 ? "Nowhere on the website at the moment." : undefined}>
              {usage.length > 0 && (
                <ul className="space-y-2 text-sm">
                  {usage.map((u) => {
                    const href = usageHref(u);
                    return (
                      <li key={`${u.kind}-${u.id}`}>
                        {href ? (
                          <Link href={href} className="text-gold hover:underline">
                            {u.label}
                          </Link>
                        ) : (
                          u.label
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          {canWrite && (
            <Card title="Actions">
              <div className="flex flex-wrap gap-3">
                {deleted ? (
                  <form action={restoreMedia.bind(null, m.id)}>
                    <SubmitButton size="sm" pendingText="Restoring…">
                      Restore image
                    </SubmitButton>
                  </form>
                ) : (
                  <>
                    {m.source === "EXTERNAL" && (
                      <form action={copyMediaToServer.bind(null, m.id)}>
                        <SubmitButton variant="outline" size="sm" pendingText="Copying…">
                          Copy to our server
                        </SubmitButton>
                      </form>
                    )}
                    {usage.length === 0 ? (
                      <DeleteButton action={deleteMedia.bind(null, m.id)} confirm="Delete this image? You can restore it from “Recently deleted” for 7 days.">
                        Delete image
                      </DeleteButton>
                    ) : isStylePhoto ? (
                      <p className="text-sm text-muted">
                        This image is the photo of a style, and a style always needs a photo. To delete it, choose another photo for that
                        style (or delete the style) first.
                      </p>
                    ) : (
                      <div className="w-full space-y-3">
                        {inUseBanner ? (
                          <p className="text-sm text-muted">This image is used in {places}. To delete it, use “Delete anyway” at the top of the page.</p>
                        ) : (
                          <>
                            <p className="text-sm text-muted">
                              This image is used in {places}. You can replace it there first, or delete it anyway: it is then removed from{" "}
                              {usage.length === 1 ? "that place" : "all of them"}, which are left without an image.
                            </p>
                            {deleteAnyway}
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
