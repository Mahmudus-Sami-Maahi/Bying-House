"use client";

import { RotateCcw, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { deleteMediaSelection, restoreMediaSelection } from "@/lib/admin/media-actions";
import { photo } from "@/lib/site";

export interface MediaTile {
  id: string;
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  source: string;
  deletedLabel: string | null;
}

/**
 * The media library grid. With write access, every tile can be deleted (or, under "Recently
 * deleted", restored) on its own, and tiles can be ticked for "Delete selected" / "Restore selected".
 * Images still used on the website are kept by the API; the notice afterwards says how many.
 */
export function MediaGrid({ items, deletedView, canWrite, back }: { items: MediaTile[]; deletedView: boolean; canWrite: boolean; back: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allOnPage = items.length > 0 && selected.length === items.length;

  return (
    <>
      {canWrite && (
        <div className="mb-3 flex items-center gap-3 text-sm">
          <label className="inline-flex cursor-pointer items-center gap-2 text-ink-soft">
            <input
              type="checkbox"
              className="size-4 accent-gold"
              checked={allOnPage}
              onChange={() => setSelected(allOnPage ? [] : items.map((m) => m.id))}
            />
            Select all on this page
          </label>
          {selected.length > 0 && <span className="text-muted">{selected.length} selected</span>}
        </div>
      )}

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((m) => {
          const ticked = selected.includes(m.id);
          return (
            <li key={m.id} className="group/tile relative">
              <Link
                href={`/admin/media/${m.id}`}
                className={`block overflow-hidden rounded-2xl border bg-surface hover:border-gold ${ticked ? "border-gold ring-2 ring-gold" : "border-line"}`}
              >
                <span className="relative block aspect-[4/3] bg-surface-muted">
                  <Image src={photo(m.url, 400)} alt="" fill sizes="(min-width: 1024px) 220px, 45vw" className="object-cover" />
                  {m.source === "EXTERNAL" && (
                    <span className="absolute bottom-2 left-2">
                      <Badge>Unsplash</Badge>
                    </span>
                  )}
                </span>
                <span className="block p-3">
                  <span className="line-clamp-2 text-sm text-ink">{m.alt || <em className="text-danger">No description</em>}</span>
                  <span className="mt-1 block text-xs text-muted">
                    {m.width && m.height ? `${m.width} × ${m.height}` : "Size unknown"}
                    {m.deletedLabel ? ` · deleted ${m.deletedLabel}` : ""}
                  </span>
                </span>
              </Link>

              {canWrite && (
                <>
                  <label className="absolute top-2 left-2 z-10 inline-flex size-8 cursor-pointer items-center justify-center rounded-lg bg-surface/90 shadow-card backdrop-blur">
                    <input type="checkbox" className="size-4 accent-gold" checked={ticked} onChange={() => toggle(m.id)} aria-label={`Select ${m.alt || "image"}`} />
                  </label>
                  <form
                    action={deletedView ? restoreMediaSelection : deleteMediaSelection}
                    className="absolute top-2 right-2 z-10 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/tile:opacity-100 sm:group-focus-within/tile:opacity-100"
                  >
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="back" value={back} />
                    {deletedView ? (
                      <SubmitButton size="sm" variant="outline" pendingText="…" className="!h-8 !bg-surface !px-2.5">
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span className="sr-only">Restore {m.alt || "image"}</span>
                      </SubmitButton>
                    ) : (
                      <ConfirmSubmit
                        message={`Delete “${m.alt || "this image"}”? If it is still used on the website it will be kept, and you can open it to see where. Deleted images can be restored for 7 days.`}
                        pendingText="…"
                        className="!h-8 !bg-surface !px-2.5"
                        title="Delete image"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        <span className="sr-only">Delete {m.alt || "image"}</span>
                      </ConfirmSubmit>
                    )}
                  </form>
                </>
              )}
            </li>
          );
        })}
      </ul>

      {canWrite && selected.length > 0 && (
        <div className="sticky bottom-4 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-3 pl-5 shadow-lift backdrop-blur">
          <span className="text-sm font-medium text-ink">
            {selected.length} {selected.length === 1 ? "image" : "images"} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={button("outline", "sm")} onClick={() => setSelected([])}>
              <X className="size-4" aria-hidden="true" /> Clear
            </button>
            <form action={deletedView ? restoreMediaSelection : deleteMediaSelection}>
              {selected.map((id) => (
                <input key={id} type="hidden" name="id" value={id} />
              ))}
              <input type="hidden" name="back" value={back} />
              {deletedView ? (
                <SubmitButton size="sm" pendingText="Restoring…">
                  <RotateCcw className="size-4" aria-hidden="true" /> Restore selected
                </SubmitButton>
              ) : (
                <ConfirmSubmit
                  message={`Delete ${selected.length} ${selected.length === 1 ? "image" : "images"}? Images still used on the website are kept. Deleted images can be restored for 7 days.`}
                  pendingText="Deleting…"
                >
                  <Trash2 className="size-4" aria-hidden="true" /> Delete selected
                </ConfirmSubmit>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
