import Image from "next/image";
import type { AdminFormState } from "@/lib/admin/form-state";
import { ICON_KEYS } from "@/lib/icons";
import { photo } from "@/lib/site";

/* Form controls for content editing. Server-safe (no hooks); used inside client forms too. */

export interface MediaOption {
  id: string;
  url: string;
  alt: string;
}

const labelClass = "mb-1.5 block text-[0.8125rem] font-medium text-ink-soft";

function FieldMessage({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
      {hint}
    </p>
  ) : null;
}

function describedBy(id: string, hint?: string, error?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

/** Errors for list fields arrive as "points.0"; show them on the list itself. */
export function errorFor(state: AdminFormState, name: string): string | undefined {
  return state.errors[name] ?? Object.entries(state.errors).find(([key]) => key.startsWith(`${name}.`))?.[1];
}

export function TextArea({
  name,
  label,
  state,
  defaultValue,
  hint,
  rows = 4,
  optional,
}: {
  name: string;
  label: string;
  state: AdminFormState;
  defaultValue?: string;
  hint?: string;
  rows?: number;
  optional?: boolean;
}) {
  const id = `f-${name}`;
  const error = errorFor(state, name);
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        className="field"
        defaultValue={state.values?.[name] ?? defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

export function Checkbox({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-gold" />
      <span>
        <span className="font-medium text-ink">{label}</span>
        {hint && <span className="block text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function IconSelect({ name, label, state, defaultValue, hint }: { name: string; label: string; state: AdminFormState; defaultValue?: string; hint?: string }) {
  const id = `f-${name}`;
  const error = errorFor(state, name);
  const current = state.values?.[name] ?? defaultValue ?? "";
  const keys = current && !ICON_KEYS.includes(current) ? [current, ...ICON_KEYS] : ICON_KEYS;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} name={name} className="field" defaultValue={current} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)}>
        <option value="" disabled>
          Choose…
        </option>
        {keys.map((key) => (
          <option key={key} value={key}>
            {key.replace(/-/g, " ")}
          </option>
        ))}
      </select>
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/**
 * Pick one image from the media library (thumbnails as radio buttons; works
 * without JavaScript). New images are uploaded in the Media library.
 */
export function MediaPicker({
  name,
  label,
  state,
  media,
  defaultValue,
  optional,
  hint,
}: {
  name: string;
  label: string;
  state: AdminFormState;
  media: MediaOption[];
  defaultValue?: string | null;
  optional?: boolean;
  hint?: string;
}) {
  const error = errorFor(state, name);
  const current = state.values?.[name] ?? defaultValue ?? "";
  return (
    <fieldset aria-describedby={error ? `f-${name}-error` : undefined}>
      <legend className={labelClass}>
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </legend>
      <p className="mb-2 text-xs text-muted">
        {hint ? `${hint} ` : ""}
        Missing an image?{" "}
        <a href="/admin/media" target="_blank" rel="noopener" className="font-medium text-gold hover:underline">
          Upload it in the Media library<span className="sr-only"> (opens in a new tab)</span>
        </a>
        , then reload this page.
      </p>
      <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-5">
        {optional && (
          <label className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted has-[:checked]:border-gold has-[:checked]:ring-2 has-[:checked]:ring-gold">
            <input type="radio" name={name} value="" defaultChecked={!current} className="sr-only" />
            No image
          </label>
        )}
        {media.map((m) => (
          <label
            key={m.id}
            title={m.alt}
            className="relative aspect-square cursor-pointer overflow-hidden rounded-lg border border-line has-[:checked]:border-gold has-[:checked]:ring-2 has-[:checked]:ring-gold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink"
          >
            <input
              type="radio"
              name={name}
              value={m.id}
              defaultChecked={current === m.id}
              aria-label={m.alt || "Untitled image"}
              className="sr-only"
            />
            <Image src={photo(m.url, 300)} alt={m.alt || "Image"} fill sizes="120px" className="object-cover" />
          </label>
        ))}
      </div>
      {error && (
        <p id={`f-${name}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function StatusSelect({ state, defaultValue = "DRAFT" }: { state: AdminFormState; defaultValue?: string }) {
  const current = state.values?.status || defaultValue;
  return (
    <div>
      <label htmlFor="f-status" className={labelClass}>
        Status
      </label>
      <select id="f-status" name="status" className="field" defaultValue={current}>
        <option value="PUBLISHED">Published — shown on the website</option>
        <option value="DRAFT">Draft — hidden until published</option>
        <option value="ARCHIVED">Archived — hidden, kept for later</option>
      </select>
    </div>
  );
}
