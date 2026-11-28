"use client";

import { CheckCircle2, ImagePlus, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { MEDIA_FOLDER_DESCRIPTIONS, MEDIA_FOLDER_LABELS, MEDIA_FOLDERS, type MediaFolder } from "@/lib/admin/media-folders";
import { button } from "@/components/ui";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const MAX_BYTES = 10 * 1024 * 1024;
const formatSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

interface Entry {
  uid: string;
  file: File;
  preview: string;
  alt: string;
  status: "ready" | "uploading" | "done" | "error";
  message?: string;
  id?: string;
}

/**
 * Choose one or more images, describe each (alt text is required), upload.
 * Files go to the streaming upload route one at a time; the API checks the
 * real file type, re-encodes it and stores it.
 */
export function MediaUploader({
  onUploaded,
  prompt = "Choose images or drop them here",
  folder: fixedFolder,
}: {
  /** Called with the ids uploaded in this run (e.g. to add them to a category gallery). */
  onUploaded?: (ids: string[]) => Promise<{ ok: true } | { ok: false; message: string }>;
  prompt?: string;
  /** The admin section the uploads belong to; without it (Media library) the uploader asks. */
  folder?: MediaFolder;
} = {}) {
  const folderId = useId();
  const [chosenFolder, setChosenFolder] = useState<MediaFolder>("general");
  const folder = fixedFolder ?? chosenFolder;
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [afterError, setAfterError] = useState<string | null>(null);

  const update = (uid: string, patch: Partial<Entry>) =>
    setEntries((current) => current.map((e) => (e.uid === uid ? { ...e, ...patch } : e)));

  const choose = (files: FileList | null) => {
    if (!files) return;
    const added = [...files].map((file, i) => ({
      uid: `${Date.now()}-${i}-${file.name}`,
      file,
      preview: URL.createObjectURL(file),
      alt: "",
      status: file.size > MAX_BYTES ? ("error" as const) : ("ready" as const),
      message: file.size > MAX_BYTES ? "Larger than 10 MB." : undefined,
    }));
    setEntries((current) => [...current, ...added]);
    if (input.current) input.current.value = "";
  };

  const upload = async () => {
    const queue = entries.filter((e) => e.status === "ready" || (e.status === "error" && e.file.size <= MAX_BYTES));
    const missing = queue.filter((e) => !e.alt.trim());
    if (missing.length > 0) {
      for (const e of missing) update(e.uid, { status: "error", message: "Describe the image first (alt text)." });
      return;
    }
    setBusy(true);
    setAfterError(null);
    const uploaded: string[] = [];
    for (const entry of queue) {
      update(entry.uid, { status: "uploading", message: undefined });
      const form = new FormData();
      form.set("alt", entry.alt.trim());
      form.set("folder", folder);
      form.set("file", entry.file, entry.file.name);
      try {
        const response = await fetch("/admin/media/upload", { method: "POST", body: form });
        const body = (await response.json().catch(() => ({}))) as {
          data?: { id: string };
          error?: { message: string; details?: { message: string }[] };
        };
        if (response.ok && body.data) {
          update(entry.uid, { status: "done", id: body.data.id });
          uploaded.push(body.data.id);
        } else if (response.status === 401) {
          update(entry.uid, { status: "error", message: "Your session has ended. Sign in again, then retry." });
        } else {
          update(entry.uid, {
            status: "error",
            message: body.error?.details?.[0]?.message ?? body.error?.message ?? `Upload failed (${response.status}).`,
          });
        }
      } catch {
        update(entry.uid, { status: "error", message: "The upload was interrupted. Check the connection and retry." });
      }
    }
    if (onUploaded && uploaded.length > 0) {
      try {
        const after = await onUploaded(uploaded);
        if (!after.ok) setAfterError(`Uploaded to the library, but not added here: ${after.message}`);
      } catch {
        setAfterError("Uploaded to the library, but not added here. Reload the page and add them from the library.");
      }
    }
    setBusy(false);
    router.refresh();
  };

  const pending = entries.filter((e) => e.status !== "done");

  return (
    <div className="space-y-4">
      {!fixedFolder && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={folderId} className="text-[0.8125rem] font-medium text-ink-soft">
            Section
          </label>
          <select id={folderId} className="field !h-10 w-auto" value={chosenFolder} onChange={(e) => setChosenFolder(e.target.value as MediaFolder)}>
            {MEDIA_FOLDERS.map((f) => (
              <option key={f} value={f}>
                {MEDIA_FOLDER_LABELS[f]} — {MEDIA_FOLDER_DESCRIPTIONS[f]}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted">The editors of that section offer these images.</span>
        </div>
      )}
      <label
        htmlFor={inputId}
        className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface p-8 text-center hover:border-gold focus-within:border-gold"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          choose(event.dataTransfer.files);
        }}
      >
        <ImagePlus className="size-8 text-gold" aria-hidden="true" />
        <span className="font-medium text-ink">{prompt}</span>
        <span className="text-xs text-muted">JPEG, PNG, WebP or AVIF · up to 10 MB and 8000 × 8000 px each · stored as WebP</span>
        <input id={inputId} ref={input} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(event) => choose(event.target.files)} />
      </label>

      {entries.length > 0 && (
        <ul className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.uid} className="flex flex-wrap items-start gap-4 rounded-xl border border-line bg-surface p-3">
              {/* A local preview of the chosen file (object URL), not a remote image. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={entry.preview} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-sm font-medium text-ink">
                  {entry.file.name} <span className="font-normal text-muted">· {formatSize(entry.file.size)}</span>
                </p>
                {entry.status === "done" ? (
                  <p className="flex items-center gap-2 text-sm text-success">
                    <CheckCircle2 className="size-4" aria-hidden="true" /> Uploaded.
                    {entry.id && (
                      <Link href={`/admin/media/${entry.id}`} className="font-medium text-gold hover:underline">
                        Open
                      </Link>
                    )}
                  </p>
                ) : (
                  <>
                    <label className="block text-xs font-medium text-ink-soft" htmlFor={`alt-${entry.uid}`}>
                      Description for visitors who cannot see the image (alt text)
                    </label>
                    <input
                      id={`alt-${entry.uid}`}
                      className="field"
                      maxLength={300}
                      value={entry.alt}
                      disabled={entry.status === "uploading"}
                      onChange={(event) => update(entry.uid, { alt: event.target.value, ...(entry.status === "error" ? { status: "ready", message: undefined } : {}) })}
                      placeholder="e.g. Sewing line at a partner factory in Gazipur"
                    />
                  </>
                )}
                {entry.status === "uploading" && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Uploading…
                  </p>
                )}
                {entry.status === "error" && entry.message && (
                  <p className="flex items-center gap-2 text-sm font-medium text-danger" role="alert">
                    <XCircle className="size-4" aria-hidden="true" /> {entry.message}
                  </p>
                )}
              </div>
              {entry.status !== "uploading" && entry.status !== "done" && (
                <button
                  type="button"
                  className="text-xs text-muted underline hover:text-danger"
                  onClick={() => setEntries((current) => current.filter((e) => e.uid !== entry.uid))}
                >
                  Remove<span className="sr-only"> {entry.file.name}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {afterError && (
        <p className="flex items-center gap-2 text-sm font-medium text-danger" role="alert">
          <XCircle className="size-4" aria-hidden="true" /> {afterError}
        </p>
      )}

      {pending.length > 0 && (
        <button type="button" className={button("primary", "md")} disabled={busy} onClick={upload}>
          {busy ? "Uploading…" : `Upload ${pending.length} ${pending.length === 1 ? "image" : "images"}`}
        </button>
      )}
    </div>
  );
}
