"use client";

import { ImagePlus, Images, Loader2, Search, Trash2, X } from "lucide-react";
import Image from "next/image";
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition } from "react";
import type { AdminFormState } from "@/lib/admin/form-state";
import { imageById, sectionImages } from "@/lib/admin/media-actions";
import { MEDIA_FOLDER_LABELS, type MediaFolder } from "@/lib/admin/media-folders";
import { photo } from "@/lib/site";

export interface ImageOption {
  id: string;
  url: string;
  alt: string;
}

/** The admin section whose images a generated editor offers (page sections: pages; site blocks: site). */
export const ImageFolderContext = createContext<MediaFolder>("general");

/** Lets a form with an "Unsaved changes" indicator (BlockForm) hear about a new image. */
export const ImageChangeContext = createContext<(() => void) | null>(null);

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const MAX_BYTES = 10 * 1024 * 1024;

const labelClass = "mb-1.5 block text-[0.8125rem] font-medium text-ink-soft";
const smallButton =
  "inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-gold/50 hover:text-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none disabled:opacity-50";

/**
 * One image of one editor (a team portrait, a category banner, a section photo…). It shows only
 * the image chosen here, and offers two ways to change it, both limited to this editor's section
 * of the library ("folder"): upload a new image, or choose one of the images already uploaded
 * for this section. Other sections' images are never offered; the whole library stays in
 * Admin → Media library. The chosen image id is sent with the form as `name`.
 */
export function ImageField({
  name,
  label,
  folder,
  state,
  defaultValue,
  known = [],
  optional,
  hint,
}: {
  name: string;
  label: string;
  folder: MediaFolder;
  state: AdminFormState;
  defaultValue?: string | null;
  /** Images already known to the page, to show the current one without asking the server. */
  known?: readonly ImageOption[];
  optional?: boolean;
  hint?: string;
}) {
  const baseId = useId();
  const notifyChange = useContext(ImageChangeContext);
  const initialId = state.values?.[name] ?? defaultValue ?? "";
  const [selected, setSelected] = useState<ImageOption | null>(() => known.find((m) => m.id === initialId) ?? (initialId ? { id: initialId, url: "", alt: "" } : null));
  const [panel, setPanel] = useState<"none" | "upload" | "choose">("none");
  const error = state.errors[name];
  const sectionName = MEDIA_FOLDER_LABELS[folder];

  // The current image is not among the known ones (e.g. an older upload): fetch its preview.
  useEffect(() => {
    if (!selected || selected.url) return;
    let active = true;
    imageById(selected.id).then((found) => {
      if (active && found) setSelected(found);
    });
    return () => {
      active = false;
    };
  }, [selected]);

  const choose = (image: ImageOption | null) => {
    setSelected(image);
    setPanel("none");
    notifyChange?.();
  };

  return (
    <div role="group" aria-labelledby={`${baseId}-label`} aria-describedby={error ? `${baseId}-error` : undefined}>
      <p id={`${baseId}-label`} className={labelClass}>
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </p>
      {hint && <p className="mb-2 text-xs text-muted">{hint}</p>}
      <input type="hidden" name={name} value={selected?.id ?? ""} />

      <div className={`flex flex-col gap-4 rounded-xl border p-3 sm:flex-row sm:items-center ${error ? "border-danger" : "border-line"}`}>
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-surface-muted sm:w-40">
          {selected?.url ? (
            <Image src={photo(selected.url, 400)} alt={selected.alt || "Chosen image"} fill sizes="160px" className="object-cover" />
          ) : selected ? (
            <span className="absolute inset-0 grid place-items-center">
              <Loader2 className="size-5 animate-spin text-muted" aria-label="Loading the image" />
            </span>
          ) : (
            <span className="absolute inset-0 grid place-items-center text-xs text-muted">No image</span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {selected?.alt && <p className="line-clamp-2 text-sm text-ink-soft">{selected.alt}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={smallButton} onClick={() => setPanel(panel === "upload" ? "none" : "upload")} aria-expanded={panel === "upload"}>
              <ImagePlus className="size-3.5" aria-hidden="true" /> Upload new image
            </button>
            <button type="button" className={smallButton} onClick={() => setPanel(panel === "choose" ? "none" : "choose")} aria-expanded={panel === "choose"}>
              <Images className="size-3.5" aria-hidden="true" /> Choose from {sectionName} images
            </button>
            {optional && selected && (
              <button type="button" className={smallButton} onClick={() => choose(null)}>
                <Trash2 className="size-3.5" aria-hidden="true" /> Remove
              </button>
            )}
          </div>
          <p className="text-xs text-muted">Only {sectionName} images are offered here. Remember to save afterwards.</p>
        </div>
      </div>

      {panel === "upload" && <UploadPanel folder={folder} label={label} onDone={choose} onCancel={() => setPanel("none")} />}
      {panel === "choose" && <ChoosePanel folder={folder} selectedId={selected?.id ?? null} onChoose={choose} onCancel={() => setPanel("none")} />}

      {error && (
        <p id={`${baseId}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Upload straight into this section: the API checks, re-encodes and stores the file. */
function UploadPanel({ folder, label, onDone, onCancel }: { folder: MediaFolder; label: string; onDone: (image: ImageOption) => void; onCancel: () => void }) {
  const fileId = useId();
  const altId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = (files: FileList | null) => {
    const chosen = files?.[0];
    if (!chosen) return;
    setError(chosen.size > MAX_BYTES ? "This file is larger than 10 MB." : null);
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  };

  const upload = async () => {
    if (!file || file.size > MAX_BYTES) return;
    if (!alt.trim()) {
      setError("Describe the image first: what does it show?");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("alt", alt.trim());
      form.set("folder", folder);
      form.set("file", file, file.name);
      const response = await fetch("/admin/media/upload", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as {
        data?: ImageOption;
        error?: { message: string; details?: { message: string }[] };
      };
      if (!response.ok || !body.data) {
        setError(
          response.status === 401
            ? "Your session has ended. Sign in again, then retry."
            : (body.error?.details?.[0]?.message ?? body.error?.message ?? `Upload failed (${response.status}).`),
        );
        return;
      }
      onDone({ id: body.data.id, url: body.data.url, alt: body.data.alt });
    } catch {
      setError("The upload did not reach the server. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-gold/30 bg-gold-soft/40 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">New image for “{label}”</p>
        <button type="button" onClick={onCancel} className="rounded-full p-1 text-muted hover:text-ink" aria-label="Close">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        {preview && (
          <span className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-surface-muted sm:w-32">
            {/* A local preview of the chosen file (a blob: URL, not optimised). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <label htmlFor={fileId} className={labelClass}>
              Image file
            </label>
            <input id={fileId} type="file" accept={ACCEPT} onChange={(e) => pick(e.target.files)} className="block w-full text-sm" />
            <p className="mt-1 text-xs text-muted">JPEG, PNG, WebP or AVIF, up to 10 MB. Stored as WebP.</p>
          </div>
          <div>
            <label htmlFor={altId} className={labelClass}>
              What the image shows
            </label>
            <input id={altId} type="text" className="field" value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Portrait of the Managing Director in the Dhaka office" />
          </div>
        </div>
      </div>
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
      <button
        type="button"
        onClick={upload}
        disabled={!file || busy}
        className="inline-flex items-center gap-2 rounded-full bg-night px-4 py-2 text-sm font-medium text-white transition-opacity disabled:opacity-50"
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {busy ? "Uploading…" : "Upload and use"}
      </button>
    </div>
  );
}

/** The images already uploaded for this section, newest first, with a search. */
function ChoosePanel({
  folder,
  selectedId,
  onChoose,
  onCancel,
}: {
  folder: MediaFolder;
  selectedId: string | null;
  onChoose: (image: ImageOption) => void;
  onCancel: () => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [images, setImages] = useState<ImageOption[] | null>(null);
  const [pending, startTransition] = useTransition();
  const latest = useRef(0);

  useEffect(() => {
    const run = ++latest.current;
    const timer = setTimeout(
      () =>
        startTransition(async () => {
          const found = await sectionImages(folder, query);
          if (run === latest.current) setImages(found);
        }),
      query ? 250 : 0,
    );
    return () => clearTimeout(timer);
  }, [folder, query]);

  const sectionName = MEDIA_FOLDER_LABELS[folder];
  return (
    <div className="mt-3 rounded-xl border border-line bg-surface-muted/50 p-4">
      <div className="mb-3 flex items-center gap-3">
        <label htmlFor={searchId} className="sr-only">
          Search {sectionName} images
        </label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id={searchId} type="search" className="field pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${sectionName} images`} />
        </div>
        <button type="button" onClick={onCancel} className="rounded-full p-1 text-muted hover:text-ink" aria-label="Close">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      {images === null || (pending && images.length === 0) ? (
        <p className="py-6 text-center text-sm text-muted">Loading {sectionName} images…</p>
      ) : images.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          {query ? "No image matches this search." : `No ${sectionName} images yet. Use “Upload new image”.`}
        </p>
      ) : (
        <ul className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5" aria-busy={pending}>
          {images.map((image) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => onChoose(image)}
                title={image.alt}
                aria-pressed={image.id === selectedId}
                className="relative block aspect-square w-full overflow-hidden rounded-lg border border-line focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none aria-pressed:border-gold aria-pressed:ring-2 aria-pressed:ring-gold"
              >
                <Image src={photo(image.url, 300)} alt={image.alt || "Image"} fill sizes="120px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
