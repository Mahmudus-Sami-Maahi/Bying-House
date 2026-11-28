import { ArrowUpRight, Clock } from "lucide-react";
import Link from "next/link";
import { BlockForm } from "@/components/admin/section-form";
import { ThemePreview } from "@/components/admin/theme-preview";
import { Notice } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import type { FieldDescriptor } from "@/lib/admin/section-types";
import type { BlockKey } from "@/lib/admin/site-block-sections";
import { sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";
import { AreaIcon, type AreaIconKey } from "./area-nav";

const savedAt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

export interface RelatedLink {
  href: string;
  label: string;
  text: string;
}

/**
 * The editor of one site block (Site blocks, and the SEO blocks): heading, last save, related
 * links and the form generated from the block's fields (apps/api block-types.ts). The caller
 * checks the permission.
 */
export async function BlockEditor({
  blockKey,
  icon,
  related,
  children,
}: {
  blockKey: BlockKey;
  icon: AreaIconKey;
  related?: readonly RelatedLink[];
  /** Shown between the heading and the form (e.g. a status panel). */
  children?: React.ReactNode;
}) {
  const token = await sessionToken();
  const [result, media] = await Promise.all([api("get", "/api/v1/admin/site-blocks/{key}", { token, params: { key: blockKey } }), mediaOptions(token)]);
  if (!result.ok) return <Notice tone="danger">These settings are not available right now ({result.error.code}).</Notice>;
  const block = result.data;

  // The picker lists the newest images; make sure every image the block uses is among them.
  const used = block.fields
    .filter((f) => f.kind === "image")
    .map((f) => block.data[f.name])
    .filter((v): v is string => typeof v === "string" && !media.some((m) => m.id === v));
  const extra = await Promise.all(used.map((id) => api("get", "/api/v1/admin/media/{id}", { token, params: { id } })));
  for (const r of extra) if (r.ok) media.unshift({ id: r.data.id, url: r.data.url, alt: r.data.alt });

  return (
    <article aria-labelledby="block-title">
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-night text-gold-bright shadow-card">
            <AreaIcon icon={icon} className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="block-title" className="font-display text-2xl font-medium tracking-[-0.01em]">
              {block.name}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted">{block.description}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs sm:flex-col sm:items-end">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 font-medium text-ink-soft">
            <Clock className="size-3.5" aria-hidden="true" />
            {block.updatedAt ? `Saved ${savedAt.format(new Date(block.updatedAt))}` : "Original settings"}
          </span>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium text-gold transition-colors hover:bg-gold-soft focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
          >
            View website <ArrowUpRight className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </Link>
        </div>
      </header>

      {related && related.length > 0 && (
        <p className="mb-5 flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-dashed border-line px-4 py-2.5 text-xs text-muted">
          {related.map((r) => (
            <span key={r.href + r.text}>
              {r.text}:{" "}
              <Link href={r.href} className="font-medium text-gold hover:underline">
                {r.label}
              </Link>
            </span>
          ))}
        </p>
      )}

      {children}

      {/* ThemePreview listens to the inputs inside this element (by id). */}
      <div id={`block-${block.key}`} className="rounded-2xl border border-line bg-surface shadow-card">
        {block.key === "theme" && block.palette && block.presets && (
          <div className="border-b border-line p-6 sm:p-8 [&>figure]:mb-0">
            <ThemePreview formId={`block-${block.key}`} palette={block.palette} presets={block.presets} />
          </div>
        )}
        <BlockForm
          block={{ key: block.key, name: block.name, fields: block.fields as FieldDescriptor[], data: block.data, updatedAt: block.updatedAt }}
          media={media}
        />
      </div>
    </article>
  );
}

export function BlockEditorSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mb-5 flex gap-4">
        <div className="size-12 rounded-2xl bg-surface-muted" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-6 w-40 rounded bg-surface-muted" />
          <div className="h-4 w-2/3 rounded bg-surface-muted" />
        </div>
      </div>
      <div className="h-96 rounded-2xl bg-surface-muted" />
    </div>
  );
}
