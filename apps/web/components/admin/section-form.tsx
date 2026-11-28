"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useActionState, useId, useState } from "react";
import { saveSection } from "@/lib/admin/page-actions";
import { saveSiteBlock } from "@/lib/admin/site-actions";
import { type AdminFormState, idleForm } from "@/lib/admin/form-state";
import type { BlockKey } from "@/lib/admin/site-block-sections";
import { fieldName, type FieldDescriptor, type SectionTypeDescriptor } from "@/lib/admin/section-types";
import { photo } from "@/lib/site";
import { Checkbox, errorFor, IconSelect, type MediaOption, TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input, Select } from "./ui";

type Data = Record<string, unknown>;

export interface SectionFormProps {
  pageId: string;
  slug: string;
  type: SectionTypeDescriptor;
  section: { id: string; key: string; isVisible: boolean; data: Data; updatedAt?: string } | null;
  afterId?: string | null;
  media: MediaOption[];
}

/** Editor for one page section, generated from its type's field list (GET /admin/section-types). */
export function SectionForm({ pageId, slug, type, section, afterId = null, media }: SectionFormProps) {
  const [state, action] = useActionState(saveSection.bind(null, pageId, slug, section?.id ?? null, type.type, afterId), idleForm);
  const data = section?.data ?? {};
  return (
    <form action={action} noValidate className="space-y-6">
      {type.fields.length === 0 && (
        <p className="rounded-xl bg-surface-muted p-4 text-sm text-muted">
          This section has no settings of its own: {type.description.charAt(0).toLowerCase() + type.description.slice(1)}
        </p>
      )}
      {type.fields.map((field) =>
        field.kind === "list" ? (
          // Remounts with the saved rows after each successful save (updatedAt changes).
          <ListField
            key={`${field.name}-${section?.updatedAt ?? "new"}`}
            field={field}
            state={state}
            items={asItems(data[field.name])}
            media={media}
          />
        ) : (
          <ScalarField key={field.name} field={field} name={fieldName(field.name)} state={state} value={data[field.name]} media={media} />
        ),
      )}

      <fieldset className="space-y-4 rounded-xl border border-line p-4">
        <legend className="px-1 text-[0.8125rem] font-medium text-ink-soft">Display</legend>
        <Checkbox
          name="isVisible"
          label="Show this section on the website"
          defaultChecked={state.values ? state.values.isVisible === "on" : (section?.isVisible ?? true)}
        />
        <Input
          name="key"
          label="Section key (optional)"
          state={state}
          defaultValue={section?.key ?? ""}
          hint="Lowercase letters, numbers and underscores. Also the link anchor, e.g. /about#story. Leave empty for a new section to name it after its type."
          autoComplete="off"
        />
      </fieldset>

      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">{section ? "Save section" : "Add section"}</SubmitButton>
    </form>
  );
}

export interface BlockFormProps {
  block: { key: BlockKey; name: string; fields: FieldDescriptor[]; data: Data; updatedAt: string | null };
  media: MediaOption[];
}

/**
 * Editor for one site block (header, footer, intro screen), drawn from the block's field list
 * (GET /admin/site-blocks) with the same field controls as page sections.
 */
export function BlockForm({ block, media }: BlockFormProps) {
  // "Unsaved changes" until the next successful save.
  const [dirty, setDirty] = useState(false);
  const [state, action] = useActionState(async (prev: AdminFormState, formData: FormData) => {
    const next = await saveSiteBlock(block.key, prev, formData);
    if (next.status === "success") setDirty(false);
    return next;
  }, idleForm);
  return (
    <form action={action} noValidate onChange={() => setDirty(true)}>
      <div className="space-y-6 p-6 sm:p-8">
        {block.fields.map((field) =>
          field.kind === "list" ? (
            <ListField
              key={`${field.name}-${block.updatedAt ?? "new"}`}
              field={field}
              state={state}
              items={asItems(block.data[field.name])}
              media={media}
            />
          ) : (
            <ScalarField key={field.name} field={field} name={fieldName(field.name)} state={state} value={block.data[field.name]} media={media} />
          ),
        )}
      </div>
      {/* The save bar stays in view at the bottom of the screen while the form is scrolled. */}
      <div className="sticky bottom-0 z-10 flex flex-col gap-3 rounded-b-2xl border-t border-line bg-surface/95 px-6 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:px-8">
        <div className="min-w-0 flex-1 text-sm">
          {state.status === "error" || (state.status === "success" && !dirty) ? (
            <FormAlert state={state} />
          ) : (
            <p className="flex items-center gap-2 text-muted">
              <span className={`size-2 rounded-full transition-colors duration-300 ${dirty ? "bg-gold" : "bg-line"}`} aria-hidden="true" />
              {dirty ? "Unsaved changes" : "No changes yet"}
            </p>
          )}
        </div>
        <SubmitButton pendingText="Saving…" className="shrink-0">
          Save {block.name.toLowerCase()}
        </SubmitButton>
      </div>
    </form>
  );
}

const asItems = (value: unknown): Data[] =>
  Array.isArray(value) ? value.filter((v): v is Data => typeof v === "object" && v !== null) : [];

function textOf(value: unknown, kind: FieldDescriptor["kind"]): string {
  if (Array.isArray(value)) return value.join(kind === "paragraphs" ? "\n\n" : "\n");
  if (value === null || value === undefined) return "";
  return String(value);
}

function labelOf(field: FieldDescriptor) {
  return field.optional ? `${field.label} (optional)` : field.label;
}

function ScalarField({
  field,
  name,
  state,
  value,
  media,
}: {
  field: FieldDescriptor;
  name: string;
  state: AdminFormState;
  value: unknown;
  media: MediaOption[];
}) {
  const text = textOf(value ?? (typeof field.default === "string" ? field.default : undefined), field.kind);
  switch (field.kind) {
    case "paragraphs":
    case "lines":
      return (
        <TextArea
          name={name}
          label={field.label}
          state={state}
          defaultValue={text}
          hint={field.hint}
          rows={field.kind === "paragraphs" ? 7 : 5}
          optional={field.optional}
        />
      );
    case "text":
      return field.multiline ? (
        <TextArea name={name} label={field.label} state={state} defaultValue={text} hint={field.hint} rows={3} optional={field.optional} />
      ) : (
        <Input name={name} label={labelOf(field)} state={withError(state, name)} defaultValue={text} hint={field.hint} autoComplete="off" />
      );
    case "href":
      return <Input name={name} label={labelOf(field)} state={withError(state, name)} defaultValue={text} hint={field.hint} autoComplete="off" inputMode="url" />;
    case "number":
      return <Input name={name} label={labelOf(field)} state={withError(state, name)} defaultValue={text} hint={field.hint} inputMode="numeric" autoComplete="off" />;
    case "icon":
      return <IconSelect name={name} label={field.label} state={state} defaultValue={text} hint={field.hint} />;
    case "select":
      return <Select name={name} label={field.label} state={withError(state, name)} options={field.options ?? []} defaultValue={text} hint={field.hint} />;
    case "boolean":
      return (
        <Checkbox
          name={name}
          label={field.label}
          hint={field.hint}
          defaultChecked={state.values ? state.values[name] === "on" : value === undefined ? field.default === true : value === true}
        />
      );
    case "color":
      return <ColorInput name={name} label={field.label} state={state} defaultValue={text || "#16191f"} />;
    case "image":
      return (
        <MediaSelect
          name={name}
          label={labelOf(field)}
          state={state}
          media={media}
          defaultValue={state.values?.[name] ?? (typeof value === "string" ? value : "")}
          optional={field.optional}
          hint={field.hint}
        />
      );
    default:
      return null;
  }
}

/** Input and Select read `state.errors[name]` only; list rows also need errors reported deeper in the path. */
function withError(state: AdminFormState, name: string): AdminFormState {
  const error = errorFor(state, name);
  return error && !state.errors[name] ? { ...state, errors: { ...state.errors, [name]: error } } : state;
}

// --- Repeatable list -----------------------------------------------------------------------------

function ListField({ field, state, items, media }: { field: FieldDescriptor; state: AdminFormState; items: Data[]; media: MediaOption[] }) {
  const [rows, setRows] = useState(() => items.map((data, i) => ({ uid: `r${i}`, data })));
  const [counter, setCounter] = useState(items.length);
  // After a failed save, echoed values are keyed by each row's position at
  // submit time. Every row's hidden "_" field carries its uid, so values and
  // errors follow the row even if rows were moved or removed since.
  const submittedIndex = new Map<string, number>();
  const marker = `d.${field.name}.`;
  for (const [key, value] of Object.entries(state.values ?? {})) {
    if (!key.startsWith(marker) || !key.endsWith("._")) continue;
    const index = Number(key.slice(marker.length, -2));
    if (Number.isInteger(index)) submittedIndex.set(value, index);
  }
  const max = field.max ?? 50;
  const min = field.min ?? 0;
  const listError = state.errors[fieldName(field.name)];
  const label = field.itemLabel ?? "Item";

  const move = (index: number, delta: number) =>
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(index + delta, 0, row);
      return next;
    });

  return (
    <fieldset className="rounded-xl border border-line p-4" aria-describedby={listError ? `f-d.${field.name}-error` : undefined}>
      <legend className="px-1 text-[0.8125rem] font-medium text-ink-soft">
        {field.label}
        <span className="font-normal text-muted">
          {" "}
          ({rows.length}
          {max ? ` of at most ${max}` : ""})
        </span>
      </legend>
      {field.hint && <p className="mb-3 text-xs text-muted">{field.hint}</p>}
      <ol className="space-y-4">
        {rows.map((row, index) => (
          <li key={row.uid} className="rounded-xl bg-surface-muted/60 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-[0.16em] text-gold uppercase">
                {label} {index + 1}
              </p>
              <span className="inline-flex gap-1">
                <IconButton label={`Move ${label.toLowerCase()} ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Move ${label.toLowerCase()} ${index + 1} down`}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Remove ${label.toLowerCase()} ${index + 1}`}
                  disabled={rows.length <= min}
                  danger
                  onClick={() => setRows((current) => current.filter((r) => r.uid !== row.uid))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconButton>
              </span>
            </div>
            {/* Marks the row as present even if all its inputs are empty. */}
            <input type="hidden" name={`d.${field.name}.${index}._`} value={row.uid} />
            <div className="space-y-4">
              {(field.fields ?? []).map((sub) => (
                <ScalarField
                  key={sub.name}
                  field={sub}
                  name={fieldName(sub.name, { name: field.name, index })}
                  state={rowState(state, field.name, submittedIndex.get(row.uid), index)}
                  value={row.data[sub.name]}
                  media={media}
                />
              ))}
            </div>
          </li>
        ))}
      </ol>
      {rows.length < max && (
        <button
          type="button"
          onClick={() => {
            setRows((current) => [...current, { uid: `n${counter}`, data: {} }]);
            setCounter((c) => c + 1);
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-dashed border-line px-4 py-2 text-sm font-medium text-gold hover:border-gold"
        >
          <Plus className="size-4" aria-hidden="true" /> Add {label.toLowerCase()}
        </button>
      )}
      {listError && (
        <p id={`f-d.${field.name}-error`} className="mt-2 text-xs font-medium text-danger">
          {listError}
        </p>
      )}
    </fieldset>
  );
}

function IconButton({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-muted disabled:opacity-30 ${
        danger ? "text-danger" : "text-ink-soft"
      }`}
    >
      {children}
      <span className="sr-only">{label}</span>
    </button>
  );
}

/**
 * The form state as one list row sees it: echoed values and errors moved from
 * the row's position at submit time to its current position. A row added after
 * the failed save gets none (so it shows its own empty fields).
 */
function rowState(state: AdminFormState, list: string, submitted: number | undefined, current: number): AdminFormState {
  if (!state.values) return state;
  const prefix = `d.${list}.`;
  const from = `${prefix}${submitted}.`;
  const to = `${prefix}${current}.`;
  const move = (record: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(record).flatMap(([key, value]): [string, string][] => {
        if (!key.startsWith(prefix)) return [[key, value]];
        return submitted !== undefined && key.startsWith(from) ? [[to + key.slice(from.length), value]] : [];
      }),
    );
  return { ...state, values: move(state.values), errors: move(state.errors) };
}

// --- Image and colour inputs ------------------------------------------------------------------------

/** A compact image chooser: a dropdown of the library with a preview of the chosen image. */
function MediaSelect({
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
  defaultValue: string;
  optional?: boolean;
  hint?: string;
}) {
  const [selected, setSelected] = useState(defaultValue);
  const id = `f-${name}`;
  const error = errorFor(state, name);
  const current = media.find((m) => m.id === selected);
  // An image that is no longer in the first page of the library is still shown as chosen.
  const options = selected && !current ? [{ id: selected, url: "", alt: "Current image" }, ...media] : media;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
        {label}
      </label>
      <div className="flex items-start gap-3">
        <span className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-line bg-surface-muted">
          {current?.url && <Image src={photo(current.url, 200)} alt="" fill sizes="64px" className="object-cover" />}
        </span>
        <div className="min-w-0 flex-1">
          <select
            id={id}
            name={name}
            className="field"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          >
            <option value="" disabled={!optional}>
              {optional ? "No image" : "Choose an image…"}
            </option>
            {options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.alt || "Untitled image"}
              </option>
            ))}
          </select>
          {hint && !error && (
            <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
              {hint}
            </p>
          )}
          {error && (
            <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
              {error}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            Missing an image?{" "}
            <a href="/admin/media" target="_blank" rel="noopener" className="font-medium text-gold hover:underline">
              Upload it in the Media library<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , then reload this page.
          </p>
        </div>
      </div>
    </div>
  );
}

function ColorInput({ name, label, state, defaultValue }: { name: string; label: string; state: AdminFormState; defaultValue: string }) {
  const id = useId();
  const error = errorFor(state, name);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        type="color"
        name={name}
        defaultValue={state.values?.[name] ?? defaultValue}
        className="h-11 w-20 cursor-pointer rounded-lg border border-line bg-surface p-1"
        aria-invalid={error ? true : undefined}
      />
      {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
