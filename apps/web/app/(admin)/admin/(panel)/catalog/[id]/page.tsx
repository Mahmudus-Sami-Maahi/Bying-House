import { ExternalLink, X } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BannerControls } from "@/components/admin/banner-controls";
import { DeleteButton } from "@/components/admin/delete-button";
import { MediaUploader } from "@/components/admin/media-uploader";
import { Forbidden } from "@/components/admin/forbidden";
import { MoveButtons, StatusToggle } from "@/components/admin/row-actions";
import { CategoryForm } from "@/components/admin/site-forms";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { STATUS_LABELS } from "@/lib/admin/content-config";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { addToGallery, addUploadsToGallery, deleteCategory, moveStyle, setGallery, setStyleStatus } from "@/lib/admin/site-actions";
import { api } from "@/lib/api/client";
import { photo } from "@/lib/site";

export const metadata: Metadata = { title: "Edit category" };

const SAVED: Record<string, string> = {
  created: "The category has been created as a draft. Add a gallery and styles, then publish it.",
  style: "The style has been saved.",
  "deleted-style": "The style has been deleted.",
};

export default function CategoryPage({ params, searchParams }: PageProps<"/admin/catalog/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Category params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: PageProps<"/admin/catalog/[id]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.catalogWrite)) return <Forbidden permission={PERMISSIONS.catalogWrite} />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const savedParam = (await searchParams).saved;
  const saved = typeof savedParam === "string" ? savedParam : undefined;

  const token = await sessionToken();
  const [result, media] = await Promise.all([api("get", "/api/v1/admin/catalog/categories/{id}", { token, params: { id } }), mediaOptions(token)]);
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    return <Notice tone="danger">This category could not be loaded ({result.error.code}).</Notice>;
  }
  const c = result.data;
  // The picker lists the newest images; make sure the current banner is always among them,
  // so saving the details never loses it.
  if (c.cover && !media.some((m) => m.id === c.cover!.id)) media.unshift({ id: c.cover.id, url: c.cover.url, alt: c.cover.alt });
  const galleryIds = c.gallery.map((g) => g.id);
  const styleIds = c.styles.map((s) => s.id);

  return (
    <>
      <PageHeader
        title={c.name}
        description={`/products/${c.slug}`}
        crumbs={[{ href: "/admin/catalog", label: "Catalog" }]}
        action={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={c.status === "PUBLISHED" ? "success" : "neutral"}>{STATUS_LABELS[c.status]}</Badge>
            {c.status === "PUBLISHED" && (
              <Link href={`/products/${c.slug}`} target="_blank" rel="noopener" className={button("outline", "sm")}>
                View on website <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </span>
        }
      />
      {saved && SAVED[saved] && (
        <div className="mb-6">
          <Notice tone="success">{SAVED[saved]}</Notice>
        </div>
      )}

      <div className="space-y-6">
        <Card title="Banner image" description="The large photo at the top of the category page, also used on its card in the collections grid.">
          <BannerControls categoryId={c.id} slug={c.slug} name={c.name} cover={c.cover} />
        </Card>

        <Card title="Details">
          <CategoryForm category={c} media={media} />
        </Card>

        <Card title="Styles" description="Shown on the category page and in the collections explorer. Drafts stay hidden.">
          {c.styles.length === 0 ? (
            <p className="py-4 text-sm text-muted">No styles yet.</p>
          ) : (
            <ol className="divide-y divide-line">
              {c.styles.map((s, i) => {
                const published = s.status === "PUBLISHED";
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                    <MoveButtons
                      label={s.name}
                      up={i > 0 ? moveStyle.bind(null, c.id, c.slug, styleIds, s.id, "up") : null}
                      down={i < styleIds.length - 1 ? moveStyle.bind(null, c.id, c.slug, styleIds, s.id, "down") : null}
                    />
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                      <Image src={photo(s.image.url, 200)} alt="" fill sizes="48px" className="object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/catalog/${c.id}/styles/${s.id}`} className="block truncate font-medium hover:underline">
                        {s.name}
                      </Link>
                      <span className="block truncate text-xs text-muted">
                        {s.fabric} · {s.detail}
                      </span>
                    </div>
                    <Badge tone={published ? "success" : "neutral"}>{STATUS_LABELS[s.status]}</Badge>
                    <StatusToggle
                      label={s.name}
                      published={published}
                      action={setStyleStatus.bind(null, c.id, c.slug, s.id, published ? "DRAFT" : "PUBLISHED")}
                    />
                  </li>
                );
              })}
            </ol>
          )}
          <Link href={`/admin/catalog/${c.id}/styles/new`} className={button("outline", "sm", "mt-4")}>
            Add a style
          </Link>
        </Card>

        <Card title="Gallery" description="Images on the dark “Fabrics & finishes” section of the category page, in this order.">
          {c.gallery.length === 0 ? (
            <p className="py-2 text-sm text-muted">No gallery images yet.</p>
          ) : (
            <ol className="flex flex-wrap gap-3">
              {c.gallery.map((g, i) => (
                <li key={`${g.id}-${i}`} className="w-32">
                  <span className="relative block aspect-[3/4] overflow-hidden rounded-lg bg-surface-muted">
                    <Image src={photo(g.url, 300)} alt={g.alt} fill sizes="128px" className="object-cover" />
                  </span>
                  <span className="mt-2 flex items-center justify-between">
                    <MoveButtons
                      label={`image ${i + 1}`}
                      up={i > 0 ? setGallery.bind(null, c.id, c.slug, swap(galleryIds, i, i - 1)) : null}
                      down={i < galleryIds.length - 1 ? setGallery.bind(null, c.id, c.slug, swap(galleryIds, i, i + 1)) : null}
                    />
                    <form action={setGallery.bind(null, c.id, c.slug, galleryIds.filter((_, j) => j !== i))}>
                      <button type="submit" className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-danger hover:bg-danger/10">
                        <X className="size-4" aria-hidden="true" />
                        <span className="sr-only">Remove image {i + 1} from the gallery</span>
                      </button>
                    </form>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {c.gallery.length < 20 ? (
            <details className="mt-5 rounded-xl border border-dashed border-line p-4">
              <summary className="cursor-pointer text-sm font-semibold text-gold">Upload new images to the gallery</summary>
              <p className="mt-3 mb-4 text-xs text-muted">
                They are saved in the media library and added at the end of this gallery ({20 - c.gallery.length} more fit). Use ✕ above to
                take an image out of the gallery; to delete it from the website entirely, use the Media library.
              </p>
              <MediaUploader folder="catalog" onUploaded={addUploadsToGallery.bind(null, c.id, c.slug)} prompt="Choose gallery images or drop them here" />
            </details>
          ) : (
            <p className="mt-5 text-xs text-muted">The gallery is full (20 images). Remove one to add another.</p>
          )}
          <details className="mt-3 rounded-xl border border-dashed border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold text-gold">Add images from the library</summary>
            <form action={addToGallery.bind(null, c.id, c.slug, galleryIds)} className="mt-4 space-y-3">
              <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-6">
                {media
                  .filter((m) => !galleryIds.includes(m.id))
                  .map((m) => (
                    <label
                      key={m.id}
                      title={m.alt}
                      className="relative aspect-square cursor-pointer overflow-hidden rounded-lg border border-line has-[:checked]:ring-2 has-[:checked]:ring-gold"
                    >
                      <input
                        type="checkbox"
                        name="add"
                        value={m.id}
                        aria-label={m.alt || "Untitled image"}
                        className="absolute top-1.5 left-1.5 z-10 size-4 accent-gold"
                      />
                      <Image src={photo(m.url, 300)} alt={m.alt || "Image"} fill sizes="120px" className="object-cover" />
                    </label>
                  ))}
              </div>
              <SubmitButton size="sm" pendingText="Adding…">
                Add selected images
              </SubmitButton>
            </form>
          </details>
        </Card>

        <Card title="Delete category" description="Deletes the category with its styles and gallery. The images stay in the library; inquiries keep the category name.">
          <DeleteButton action={deleteCategory.bind(null, c.id, c.slug)} confirm={`Delete the category "${c.name}" and its ${c.styles.length} styles?`}>
            Delete category
          </DeleteButton>
        </Card>
      </div>
    </>
  );
}

function swap(ids: string[], a: number, b: number): string[] {
  const out = [...ids];
  [out[a], out[b]] = [out[b], out[a]];
  return out;
}
