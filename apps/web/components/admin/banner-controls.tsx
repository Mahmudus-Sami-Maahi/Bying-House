"use client";

import { ImagePlus, Loader2, XCircle } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { button } from "@/components/ui";
import { removeCategoryCover, setCategoryCover } from "@/lib/admin/site-actions";
import { photo } from "@/lib/site";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const MAX_BYTES = 10 * 1024 * 1024;

interface Banner {
  id: string;
  url: string;
  alt: string;
}

/**
 * The category's banner image: preview, upload a new one (it becomes the banner straight away),
 * or remove it. Uploads go through the same streaming route as the Media library, so the API
 * checks, re-encodes and stores the file; the image is then also available in the library.
 */
export function BannerControls({ categoryId, slug, name, cover }: { categoryId: string; slug: string; name: string; cover: Banner | null }) {
  const router = useRouter();
  const fileId = useId();
  const altId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = (files: FileList | null) => {
    const chosen = files?.[0];
    if (!chosen) return;
    if (preview) URL.revokeObjectURL(preview);
    setError(chosen.size > MAX_BYTES ? "This file is larger than 10 MB." : null);
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
    if (!alt) setAlt(`${name} made by MetaMax Fashions`);
  };

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setAlt("");
    setError(null);
    if (input.current) input.current.value = "";
  };

  const upload = async () => {
    if (!file || file.size > MAX_BYTES) return;
    if (!alt.trim()) {
      setError("Describe the image first (alt text).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("alt", alt.trim());
      form.set("folder", "catalog");
      form.set("file", file, file.name);
      const response = await fetch("/admin/media/upload", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as {
        data?: { id: string };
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
      const saved = await setCategoryCover(categoryId, slug, body.data.id);
      if (!saved.ok) {
        setError(`The image was uploaded to the library, but could not be set as the banner: ${saved.message}`);
        return;
      }
      reset();
      router.refresh();
    } catch {
      setError("The upload was interrupted. Check the connection and retry.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl border border-line bg-night">
          {preview ? (
            // A local preview of the chosen file (object URL), not a remote image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
          ) : cover ? (
            <Image src={photo(cover.url, 1200)} alt={cover.alt || `${name} banner`} fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-sm text-white/60">No banner image — the page shows a plain dark banner.</span>
          )}
          {preview && <span className="absolute top-3 left-3 rounded-full bg-night/80 px-3 py-1 text-xs text-white">New image (not saved yet)</span>}
        </div>
        {cover && !preview && <p className="mt-2 truncate text-xs text-muted">Current: {cover.alt || "untitled image"}</p>}
      </div>

      <div className="space-y-4">
        {!file ? (
          <label
            htmlFor={fileId}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center hover:border-gold focus-within:border-gold"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              choose(event.dataTransfer.files);
            }}
          >
            <ImagePlus className="size-7 text-gold" aria-hidden="true" />
            <span className="text-sm font-medium text-ink">{cover ? "Upload a new banner" : "Upload a banner"}</span>
            <span className="text-xs text-muted">JPEG, PNG, WebP or AVIF · up to 10 MB · a wide photo (3:2) works best</span>
            <input id={fileId} ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(event) => choose(event.target.files)} />
          </label>
        ) : (
          <div className="space-y-3">
            <p className="truncate text-sm font-medium text-ink">{file.name}</p>
            <div>
              <label htmlFor={altId} className="mb-1.5 block text-xs font-medium text-ink-soft">
                Description for visitors who cannot see the image (alt text)
              </label>
              <input id={altId} className="field" maxLength={300} value={alt} disabled={busy} onChange={(event) => setAlt(event.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button("primary", "sm")} disabled={busy || file.size > MAX_BYTES} onClick={upload}>
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Uploading…
                  </>
                ) : (
                  "Upload and use as banner"
                )}
              </button>
              <button type="button" className={button("outline", "sm")} disabled={busy} onClick={reset}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="flex items-start gap-2 text-sm font-medium text-danger" role="alert">
            <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}

        {cover && !file && (
          <form action={removeCategoryCover.bind(null, categoryId, slug)}>
            <ConfirmSubmit
              message={`Remove the banner image from "${name}"? The page will show a plain dark banner. The image stays in the media library.`}
              confirmLabel="Remove"
              pendingText="Removing…"
            >
              Remove banner
            </ConfirmSubmit>
          </form>
        )}

        <p className="text-xs leading-5 text-muted">To use an image that is already in the library, choose it under “Banner image” in the details below.</p>
      </div>
    </div>
  );
}
