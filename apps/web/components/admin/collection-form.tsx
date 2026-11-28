"use client";

import { useActionState } from "react";
import { saveCollectionItem } from "@/lib/admin/content-actions";
import type { CollectionAdmin, FieldDef } from "@/lib/admin/content-config";
import { type AdminFormState, idleForm } from "@/lib/admin/form-state";
import type { MediaFolder } from "@/lib/admin/media-folders";
import { Checkbox, IconSelect, type MediaOption, MediaPicker, StatusSelect, TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input, Select } from "./ui";

type ItemValues = Record<string, unknown> & { id?: string; status?: string };

/** Create/edit form for any collection, generated from its field definitions. */
export function CollectionForm({ def, item, media }: { def: CollectionAdmin; item: ItemValues | null; media: MediaOption[] }) {
  const [state, action] = useActionState(saveCollectionItem.bind(null, def.key, item?.id ?? null), idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      {def.fields.map((field) => (
        <FieldControl key={field.name} field={field} state={state} value={item ? item[field.name] : undefined} media={media} folder={def.imageFolder ?? "general"} />
      ))}
      <StatusSelect state={state} defaultValue={item?.status ?? "PUBLISHED"} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">{item ? "Save changes" : `Create ${def.singular}`}</SubmitButton>
    </form>
  );
}

function FieldControl({
  field,
  state,
  value,
  media,
  folder,
}: {
  field: FieldDef;
  state: AdminFormState;
  value: unknown;
  media: MediaOption[];
  folder: MediaFolder;
}) {
  const text = value === undefined || value === null ? (field.defaultValue ?? "") : String(value);
  switch (field.kind) {
    case "textarea":
      return <TextArea name={field.name} label={field.label} state={state} defaultValue={text} hint={field.hint} optional={field.optional} />;
    case "lines":
      return (
        <TextArea
          name={field.name}
          label={field.label}
          state={state}
          defaultValue={Array.isArray(value) ? value.join("\n") : ""}
          hint={field.hint}
          rows={5}
          optional={field.optional}
        />
      );
    case "icon":
      return <IconSelect name={field.name} label={field.label} state={state} defaultValue={text} hint={field.hint} />;
    case "boolean":
      return <Checkbox name={field.name} label={field.label} defaultChecked={value === true} hint={field.hint} />;
    case "select":
      return <Select name={field.name} label={field.label} state={state} options={field.options ?? []} defaultValue={text} hint={field.hint} />;
    case "image":
      return (
        <MediaPicker
          name={field.name}
          label={field.label}
          state={state}
          media={media}
          folder={folder}
          defaultValue={(value as string | null | undefined) ?? null}
          optional={field.optional}
          hint={field.hint}
        />
      );
    default:
      return (
        <Input
          name={field.name}
          label={field.optional ? `${field.label} (optional)` : field.label}
          state={state}
          defaultValue={text}
          hint={field.hint}
          type={field.kind === "email" ? "email" : field.kind === "number" ? "text" : "text"}
          inputMode={field.kind === "number" ? "decimal" : undefined}
          autoComplete="off"
        />
      );
  }
}
